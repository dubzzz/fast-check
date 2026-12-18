import { TokenizerBlockMode, readFrom } from './ReadRegex.js';
import type { ResolvedUnicodeProperty } from './UnicodePropertyData.js';
import { resolveUnicodeProperty } from './UnicodePropertyData.js';

/**
 * Pop the last pushed token and return it,
 * Throw if unable to pop it.
 */
function safePop(tokens: RegexToken[]): RegexToken {
  const previous = tokens.pop();
  if (previous === undefined) {
    throw new Error('Unable to extract token preceeding the currently parsed one');
  }
  return previous;
}

/**
 * Internal helper checking if a character is a decimal one, ie: 0-9
 */
function isDigit(char: string): boolean {
  return char >= '0' && char <= '9';
}

type CharRegexToken = {
  type: 'Char';
  kind: 'meta' | 'simple' | 'decimal' | 'hex' | 'unicode';
  symbol: string | undefined;
  value: string;
  codePoint: number;
  escaped?: true;
  isSurrogatePair?: true;
};
type RepetitionRegexToken = {
  type: 'Repetition';
  expression: RegexToken;
  quantifier: QuantifierRegexToken;
};
type QuantifierRegexToken =
  | {
      type: 'Quantifier';
      kind: '+' | '*' | '?';
      greedy: boolean;
    }
  | {
      type: 'Quantifier';
      kind: 'Range';
      greedy: boolean;
      from: number;
      to: number | undefined; // undefined for an unbounded range such as {n,}
    };
type AlternativeRegexToken = {
  type: 'Alternative';
  expressions: RegexToken[];
};
type CharacterClassRegexToken = {
  type: 'CharacterClass';
  negate: boolean;
  unicodeSets: boolean;
  elements: RegexToken[];
  unicodeSetsSource?: string;
};
type CharacterClassRangeRegexToken = {
  type: 'CharacterClassRange';
  min: CharRegexToken;
  max: CharRegexToken;
};
type GroupRegexToken =
  | {
      type: 'Group';
      capturing: true;
      number: number;
      expression: RegexToken;
    }
  | {
      type: 'Group';
      capturing: true;
      nameRaw: string;
      name: string;
      number: number;
      expression: RegexToken;
    }
  | {
      type: 'Group';
      capturing: false;
      expression: RegexToken;
    };
type DisjunctionRegexToken = {
  type: 'Disjunction';
  left: RegexToken | null;
  right: RegexToken | null;
};
type AssertionRegexToken =
  | {
      type: 'Assertion';
      kind: '^' | '$';
      negative?: true;
    }
  | {
      type: 'Assertion';
      kind: 'Lookahead' | 'Lookbehind';
      negative?: true;
      assertion: RegexToken;
    };
type BackreferenceRegexToken =
  | {
      type: 'Backreference';
      kind: 'number';
      number: number;
      reference: number;
    }
  | {
      type: 'Backreference';
      kind: 'name';
      number: number;
      referenceRaw: string;
      reference: string;
    };
type UnicodePropertyRegexToken = ResolvedUnicodeProperty;
type StringAlternativeRegexToken = {
  type: 'StringAlternative';
  elements: RegexToken[];
};
type ClassStringDisjunctionRegexToken = {
  type: 'ClassStringDisjunction';
  alternatives: StringAlternativeRegexToken[];
};

export type RegexToken =
  | CharRegexToken
  | RepetitionRegexToken
  | QuantifierRegexToken
  | AlternativeRegexToken
  | CharacterClassRegexToken
  | CharacterClassRangeRegexToken
  | GroupRegexToken
  | DisjunctionRegexToken
  | AssertionRegexToken
  | BackreferenceRegexToken
  | UnicodePropertyRegexToken
  | ClassStringDisjunctionRegexToken;

/**
 * Create a simple char token
 */
function simpleChar(char: string, escaped?: true): CharRegexToken {
  return {
    type: 'Char',
    kind: 'simple',
    symbol: char,
    value: char,
    codePoint: char.codePointAt(0) ?? -1,
    escaped,
  };
}

/**
 * Create a meta char token corresponding to things such as \t, \n...
 */
function metaEscapedChar(block: string, symbol: string): CharRegexToken {
  return {
    type: 'Char',
    kind: 'meta',
    symbol, // eg.: \t
    value: block, // eg.: \\t
    // oxlint-disable-next-line typescript/no-non-null-assertion
    codePoint: symbol.codePointAt(0)!, // never unset by construct (see callers)
  };
}

function toSingleToken(tokens: RegexToken[], allowEmpty?: false): RegexToken;
function toSingleToken(tokens: RegexToken[], allowEmpty: true): RegexToken | undefined;
function toSingleToken(tokens: RegexToken[], allowEmpty?: boolean): RegexToken | undefined {
  if (tokens.length > 1) {
    return {
      type: 'Alternative',
      expressions: tokens,
    };
  }
  if (!allowEmpty && tokens.length === 0) {
    throw new Error(`Unsupported no token`);
  }
  return tokens[0];
}

/**
 * Create a character token based on a full block.
 * This function does not check the block itself, only call it with valid blocks.
 */
function blockToCharToken(block: string): CharRegexToken | UnicodePropertyRegexToken {
  if (block[0] === '\\') {
    const next = block[1];
    switch (next) {
      case 'c': {
        if (block.length === 3) {
          return metaEscapedChar(block, String.fromCharCode(block.charCodeAt(2) % 32));
        }
        return simpleChar('c', true);
      }
      case 'x': {
        if (block === '\\x') {
          return simpleChar('x', true);
        }
        const allDigits = block.substring(2);
        const codePoint = Number.parseInt(allDigits, 16);
        const symbol = String.fromCodePoint(codePoint);
        return { type: 'Char', kind: 'hex', symbol, value: block, codePoint };
      }
      case 'u': {
        if (block === '\\u') {
          return simpleChar('u', true);
        }
        if (block[2] !== '{' && block.length === 12) {
          const lead = Number.parseInt(block.substring(2, 6), 16);
          const trail = Number.parseInt(block.substring(8), 16);
          const codePoint = (lead - 0xd800) * 0x400 + (trail - 0xdc00) + 0x10000;
          const symbol = String.fromCodePoint(codePoint);
          return { type: 'Char', kind: 'unicode', symbol, value: block, codePoint, isSurrogatePair: true };
        }
        const allDigits = block[2] === '{' ? block.substring(3, block.length - 1) : block.substring(2);
        const codePoint = Number.parseInt(allDigits, 16);
        const symbol = String.fromCodePoint(codePoint);
        return { type: 'Char', kind: 'unicode', symbol, value: block, codePoint };
      }

      case '0': {
        return { type: 'Char', kind: 'decimal', symbol: '\0', value: block, codePoint: 0 };
      }
      case 'n': {
        return metaEscapedChar(block, '\n');
      }
      case 'f': {
        return metaEscapedChar(block, '\f');
      }
      case 'r': {
        return metaEscapedChar(block, '\r');
      }
      case 't': {
        return metaEscapedChar(block, '\t');
      }
      case 'v': {
        return metaEscapedChar(block, '\v');
      }
      case 'w':
      case 'W':
      case 'd':
      case 'D':
      case 's':
      case 'S':
      case 'b':
      case 'B': {
        return { type: 'Char', kind: 'meta', symbol: undefined, value: block, codePoint: Number.NaN };
      }
      default: {
        if (isDigit(next)) {
          const allDigits = block.substring(1);
          const codePoint = Number(allDigits);
          const symbol = String.fromCodePoint(codePoint);
          return { type: 'Char', kind: 'decimal', symbol, value: block, codePoint };
        }
        if (block.length > 2 && (next === 'p' || next === 'P')) {
          const negative = next === 'P';
          const propertySpec = block.substring(3, block.length - 1);
          return resolveUnicodeProperty(propertySpec, negative);
        }
        const char = block.substring(1); // TODO - Properly handle unicode
        return simpleChar(char, true);
      }
    }
  }
  return simpleChar(block);
}

function blockToClassCharToken(block: string): CharRegexToken | UnicodePropertyRegexToken {
  return block === '\\b' ? simpleChar('\b') : blockToCharToken(block);
}

/**
 * Check if at least one code point, surrogates excluded, matches the regex
 */
function matchesSomeCodePoint(regex: RegExp): boolean {
  for (let codePoint = 0; codePoint <= 0x10ffff; codePoint = codePoint !== 0xd7ff ? codePoint + 1 : 0xe000) {
    if (regex.test(String.fromCodePoint(codePoint))) {
      return true;
    }
  }
  return false;
}

/**
 * Read the value of a string of \q{...}.
 * The RegExp constructor only accepts characters within \q{...}, so all its tokens are characters with a symbol.
 */
function stringLiteralValue(string: AlternativeRegexToken): string {
  let value = '';
  for (const char of string.expressions) {
    if (char.type !== 'Char' || char.symbol === undefined) {
      throw new Error(`Unexpected token within a string of \\q{...}: ${JSON.stringify(char)}`);
    }
    value += char.symbol;
  }
  return value;
}

/**
 * Collect the strings of \q{...} not made of exactly one character, out of the members of a class
 */
function multiCharacterStrings(members: RegexToken[]): AlternativeRegexToken[] {
  const strings: AlternativeRegexToken[] = [];
  for (const member of members) {
    if (member.type === 'ClassStringDisjunction') {
      for (const string of member.alternatives) {
        if (string.elements.length !== 1) {
          strings.push({ type: 'Alternative', expressions: string.elements });
        }
      }
    }
  }
  return strings;
}

/**
 * Build the token of a class relying on the syntax specific to unicode sets mode, such as nested classes, differences
 * or intersections. The class is kept as a whole for its code points. Out of its strings of \q{...} not made of
 * exactly one character, the ones it still contains once its operations applied become alternatives to it.
 */
function unicodeSetsClassToken(classSource: string, negate: boolean, strings: AlternativeRegexToken[]): RegexToken {
  const classToken: RegexToken = {
    type: 'CharacterClass',
    negate,
    unicodeSets: true,
    elements: [],
    unicodeSetsSource: classSource,
  };
  if (strings.length === 0) {
    return classToken;
  }
  const classRegex = new RegExp(`^${classSource}$`, 'v');
  const seen = new Set<string>();
  const containedStrings: AlternativeRegexToken[] = [];
  for (const string of strings) {
    const value = stringLiteralValue(string);
    // For [[\q{ab|cd}x]&&[\q{ab}x]], strings are "ab", "cd" and "ab" again (x is a single character, not a string).
    // We don't push the second "ab": an intersection only keeps the strings written on both of its sides, so they
    // always come more than once. Pushing each copy would make "ab" two branches against one for x, so "ab" would be
    // generated 2/3 of the time instead of 1/2 as for the equivalent [x\q{ab}].
    if (seen.has(value)) {
      continue;
    }
    seen.add(value);
    // We don't push "cd" either: only written on the left side of the intersection, the class doesn't contain it
    if (classRegex.test(value)) {
      containedStrings.push(string);
    }
  }
  const branches: RegexToken[] =
    containedStrings.length === 0 || matchesSomeCodePoint(classRegex)
      ? [classToken, ...containedStrings]
      : containedStrings;
  return branches.reduce((left, right) => ({ type: 'Disjunction', left, right }));
}

/**
 * Build tokens corresponding to the received regex and push them into the passed array of tokens
 */
function pushTokens(
  tokens: RegexToken[],
  regexSource: string,
  unicodeMode: boolean,
  unicodeSetsMode: boolean,
  groups: { lastIndex: number; named: Map<string, number> },
): void {
  let disjunctions: (RegexToken | null)[] | null = null;
  const blockMode = unicodeSetsMode ? TokenizerBlockMode.FullUnicodeSets : TokenizerBlockMode.Full;
  for (
    let index = 0, block = readFrom(regexSource, index, unicodeMode, blockMode);
    index !== regexSource.length;
    index += block.length, block = readFrom(regexSource, index, unicodeMode, blockMode)
  ) {
    const firstInBlock = block[0];
    switch (firstInBlock) {
      case '|': {
        if (disjunctions === null) {
          disjunctions = [];
        }
        disjunctions.push(toSingleToken(tokens.splice(0), true) || null);
        break;
      }
      case '.': {
        tokens.push({ type: 'Char', kind: 'meta', symbol: block, value: block, codePoint: Number.NaN });
        break;
      }
      case '*':
      case '+': {
        const previous = safePop(tokens);
        tokens.push({
          type: 'Repetition',
          expression: previous,
          quantifier: { type: 'Quantifier', kind: firstInBlock, greedy: true },
        });
        break;
      }
      case '?': {
        const previous = safePop(tokens);
        if (previous.type === 'Repetition') {
          previous.quantifier.greedy = false;
          tokens.push(previous);
        } else {
          tokens.push({
            type: 'Repetition',
            expression: previous,
            quantifier: { type: 'Quantifier', kind: firstInBlock, greedy: true },
          });
        }
        break;
      }
      case '{': {
        if (block === '{') {
          tokens.push(simpleChar(block));
          break;
        }
        const previous = safePop(tokens);
        const quantifierText = block.substring(1, block.length - 1);
        const quantifierTokens = quantifierText.split(','); // at that point quantifierTokens.length is either 1 or 2 by construct
        const from = Number(quantifierTokens[0]);
        const to =
          quantifierTokens.length === 1
            ? from // to = from, only {from} characters accepted, not less not more
            : quantifierTokens[1].length !== 0
              ? Number(quantifierTokens[1]) // from and to may diverge
              : undefined; // to is accepting anything >=from
        tokens.push({
          type: 'Repetition',
          expression: previous,
          quantifier: { type: 'Quantifier', kind: 'Range', greedy: true, from, to },
        });
        break;
      }
      case '[': {
        const blockContent = block.substring(1, block.length - 1);
        const subTokens: (
          | CharRegexToken
          | CharacterClassRangeRegexToken
          | UnicodePropertyRegexToken
          | ClassStringDisjunctionRegexToken
        )[] = [];

        let negate = false;
        let previousWasSimpleDash = false;
        let previousSubBlock = '';
        let unicodeSetsOnly = false;
        for (
          let subIndex = 0, subBlock = readFrom(blockContent, subIndex, unicodeMode, TokenizerBlockMode.Character);
          subIndex !== blockContent.length;
          subIndex += subBlock.length,
            subBlock = readFrom(blockContent, subIndex, unicodeMode, TokenizerBlockMode.Character)
        ) {
          if (subIndex === 0 && subBlock === '^') {
            negate = true;
            continue;
          }
          if (
            unicodeSetsMode &&
            (subBlock === '[' || // nested class
              ((subBlock === '-' || subBlock === '&') && subBlock === previousSubBlock)) // difference or intersection
          ) {
            unicodeSetsOnly = true;
          } else if (unicodeSetsMode && subBlock === '\\q') {
            // String literals \q{ab|c|}: one string per alternative
            const strings: StringAlternativeRegexToken[] = [{ type: 'StringAlternative', elements: [] }];
            for (subIndex += 3; blockContent[subIndex] !== '}'; subIndex += subBlock.length) {
              subBlock = readFrom(blockContent, subIndex, unicodeMode, TokenizerBlockMode.Character);
              if (subBlock === '|') {
                strings.push({ type: 'StringAlternative', elements: [] });
              } else {
                strings[strings.length - 1].elements.push(blockToClassCharToken(subBlock));
              }
            }
            subTokens.push({ type: 'ClassStringDisjunction', alternatives: strings });
            previousSubBlock = '}';
            subBlock = '}'; // the closing brace, skipped by the loop increment
            continue;
          }
          previousSubBlock = subBlock;
          const newToken = blockToClassCharToken(subBlock);
          if (subBlock === '-') {
            subTokens.push(newToken);
            previousWasSimpleDash = true;
          } else {
            const operand1Token = subTokens.length >= 2 ? subTokens[subTokens.length - 2] : undefined;
            if (
              previousWasSimpleDash &&
              operand1Token !== undefined &&
              operand1Token.type === 'Char' &&
              newToken.type === 'Char' // Always true for unicode regexes: JavaScript engines forbids /[a-\p{Letter}]/u
            ) {
              subTokens.pop(); // dash
              subTokens.pop(); // operator 1
              subTokens.push({ type: 'CharacterClassRange', min: operand1Token, max: newToken });
            } else {
              subTokens.push(newToken);
            }
            previousWasSimpleDash = false;
          }
        }
        if (unicodeSetsOnly) {
          tokens.push(unicodeSetsClassToken(block, negate, multiCharacterStrings(subTokens)));
          break;
        }
        tokens.push({ type: 'CharacterClass', negate, unicodeSets: unicodeSetsMode, elements: subTokens });
        break;
      }
      case '(': {
        const blockContent = block.substring(1, block.length - 1);
        const subTokens: RegexToken[] = [];
        if (blockContent[0] === '?') {
          if (blockContent[1] === ':') {
            pushTokens(subTokens, blockContent.substring(2), unicodeMode, unicodeSetsMode, groups);
            tokens.push({
              type: 'Group',
              capturing: false,
              expression: toSingleToken(subTokens),
            });
          } else if (blockContent[1] === '=' || blockContent[1] === '!') {
            pushTokens(subTokens, blockContent.substring(2), unicodeMode, unicodeSetsMode, groups);
            tokens.push({
              type: 'Assertion',
              kind: 'Lookahead',
              negative: blockContent[1] === '!' ? true : undefined,
              assertion: toSingleToken(subTokens),
            });
          } else if (blockContent[1] === '<' && (blockContent[2] === '=' || blockContent[2] === '!')) {
            pushTokens(subTokens, blockContent.substring(3), unicodeMode, unicodeSetsMode, groups);
            tokens.push({
              type: 'Assertion',
              kind: 'Lookbehind',
              negative: blockContent[2] === '!' ? true : undefined,
              assertion: toSingleToken(subTokens),
            });
          } else {
            const chunks = blockContent.split('>');
            if (chunks.length < 2 || chunks[0][1] !== '<') {
              throw new Error(`Unsupported regex content found at ${JSON.stringify(block)}`);
            }
            const groupIndex = ++groups.lastIndex;
            const nameRaw = chunks[0].substring(2);
            groups.named.set(nameRaw, groupIndex);
            pushTokens(subTokens, chunks.slice(1).join('>'), unicodeMode, unicodeSetsMode, groups);
            tokens.push({
              type: 'Group',
              capturing: true,
              nameRaw,
              name: nameRaw,
              number: groupIndex,
              expression: toSingleToken(subTokens),
            });
          }
        } else {
          const groupIndex = ++groups.lastIndex;
          pushTokens(subTokens, blockContent, unicodeMode, unicodeSetsMode, groups);
          tokens.push({
            type: 'Group',
            capturing: true,
            number: groupIndex,
            expression: toSingleToken(subTokens),
          });
        }
        break;
      }
      default: {
        if (block === '^') {
          tokens.push({ type: 'Assertion', kind: block });
        } else if (block === '$') {
          tokens.push({ type: 'Assertion', kind: block });
        } else if (block[0] === '\\' && isDigit(block[1])) {
          const reference = Number(block.substring(1));
          if (reference !== 0 && (unicodeMode || reference <= groups.lastIndex)) {
            tokens.push({ type: 'Backreference', kind: 'number', number: reference, reference });
          } else {
            tokens.push(blockToCharToken(block));
          }
        } else if (block[0] === '\\' && block[1] === 'k' && block.length !== 2) {
          const referenceRaw = block.substring(3, block.length - 1);
          tokens.push({
            type: 'Backreference',
            kind: 'name',
            number: groups.named.get(referenceRaw) || 0,
            referenceRaw,
            reference: referenceRaw,
          });
        } else {
          tokens.push(blockToCharToken(block));
        }
        break;
      }
    }
  }
  if (disjunctions !== null) {
    disjunctions.push(toSingleToken(tokens.splice(0), true) || null);
    let currentDisjunction: DisjunctionRegexToken = {
      type: 'Disjunction',
      left: disjunctions[0],
      right: disjunctions[1],
    };
    for (let index = 2; index < disjunctions.length; ++index) {
      currentDisjunction = {
        type: 'Disjunction',
        left: currentDisjunction,
        right: disjunctions[index],
      };
    }
    tokens.push(currentDisjunction);
  }
}

/**
 * Build the AST corresponding to the passed instance of RegExp
 */
export function tokenizeRegex(regex: RegExp): RegexToken {
  const flags = [...regex.flags];
  const unicodeSetsMode = flags.indexOf('v') !== -1;
  const unicodeMode = unicodeSetsMode || flags.indexOf('u') !== -1;
  const regexSource = regex.source;
  const tokens: RegexToken[] = [];
  pushTokens(tokens, regexSource, unicodeMode, unicodeSetsMode, { lastIndex: 0, named: new Map<string, number>() });
  return toSingleToken(tokens);
}
