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

type CharacterRegexToken = {
  type: 'Character';
  value: number; // code point
};
type CharacterSetRegexToken =
  | {
      type: 'CharacterSet';
      kind: 'any'; // .
    }
  | {
      type: 'CharacterSet';
      kind: 'digit' | 'space' | 'word'; // \d, \s, \w and their negations \D, \S, \W
      negate: boolean;
    }
  | ResolvedUnicodeProperty; // \p{...} and its negation \P{...}
type QuantifierRegexToken = {
  type: 'Quantifier';
  min: number;
  max: number; // Infinity for unbounded quantifiers such as *, + or {n,}
  greedy: boolean;
  element: RegexToken;
};
type PatternRegexToken = {
  type: 'Pattern';
  alternatives: AlternativeRegexToken[];
};
type AlternativeRegexToken = {
  type: 'Alternative';
  elements: RegexToken[];
};
type CharacterClassRegexToken = {
  type: 'CharacterClass';
  negate: boolean;
  unicodeSets: boolean; // true with the v flag
  elements: RegexToken[];
  unicodeSetsSource?: string; // source of a class relying on the syntax specific to the v flag, elements left empty
};
type CharacterClassRangeRegexToken = {
  type: 'CharacterClassRange';
  min: CharacterRegexToken;
  max: CharacterRegexToken;
};
type GroupRegexToken = {
  type: 'Group'; // non-capturing group (?:...)
  alternatives: AlternativeRegexToken[];
};
type CapturingGroupRegexToken = {
  type: 'CapturingGroup';
  name: string | null;
  alternatives: AlternativeRegexToken[];
};
type AssertionRegexToken =
  | {
      type: 'Assertion';
      kind: 'start' | 'end'; // ^ and $
    }
  | {
      type: 'Assertion';
      kind: 'lookahead' | 'lookbehind';
      negate: boolean;
      alternatives: AlternativeRegexToken[];
    }
  | {
      type: 'Assertion';
      kind: 'word'; // \b and its negation \B
      negate: boolean;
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
type StringAlternativeRegexToken = {
  type: 'StringAlternative'; // one string of \q{ab|c|}, even when made of one or zero character
  elements: RegexToken[];
};
type ClassStringDisjunctionRegexToken = {
  type: 'ClassStringDisjunction'; // string literals \q{ab|c|} of a class with the v flag
  alternatives: StringAlternativeRegexToken[];
};

export type RegexToken =
  | CharacterRegexToken
  | CharacterSetRegexToken
  | QuantifierRegexToken
  | PatternRegexToken
  | AlternativeRegexToken
  | CharacterClassRegexToken
  | CharacterClassRangeRegexToken
  | GroupRegexToken
  | CapturingGroupRegexToken
  | AssertionRegexToken
  | BackreferenceRegexToken
  | ClassStringDisjunctionRegexToken;

/**
 * Create a character token for the first code point of the received string
 */
function character(char: string): CharacterRegexToken {
  return { type: 'Character', value: char.codePointAt(0) ?? -1 };
}

/**
 * Create a character token based on a full block.
 * This function does not check the block itself, only call it with valid blocks.
 * Word boundaries \b and \B are not characters, callers have to handle them beforehand.
 */
function blockToCharToken(block: string): CharacterRegexToken | CharacterSetRegexToken {
  if (block[0] === '\\') {
    const next = block[1];
    switch (next) {
      case 'c': {
        if (block.length === 3) {
          return { type: 'Character', value: block.charCodeAt(2) % 32 };
        }
        return character('c');
      }
      case 'x': {
        if (block === '\\x') {
          return character('x');
        }
        return { type: 'Character', value: Number.parseInt(block.substring(2), 16) };
      }
      case 'u': {
        if (block === '\\u') {
          return character('u');
        }
        if (block[2] !== '{' && block.length === 12) {
          const lead = Number.parseInt(block.substring(2, 6), 16);
          const trail = Number.parseInt(block.substring(8), 16);
          return { type: 'Character', value: (lead - 0xd800) * 0x400 + (trail - 0xdc00) + 0x10000 };
        }
        const allDigits = block[2] === '{' ? block.substring(3, block.length - 1) : block.substring(2);
        return { type: 'Character', value: Number.parseInt(allDigits, 16) };
      }
      case '0': {
        return { type: 'Character', value: 0 };
      }
      case 'n': {
        return character('\n');
      }
      case 'f': {
        return character('\f');
      }
      case 'r': {
        return character('\r');
      }
      case 't': {
        return character('\t');
      }
      case 'v': {
        return character('\v');
      }
      case 'd':
      case 'D': {
        return { type: 'CharacterSet', kind: 'digit', negate: next === 'D' };
      }
      case 's':
      case 'S': {
        return { type: 'CharacterSet', kind: 'space', negate: next === 'S' };
      }
      case 'w':
      case 'W': {
        return { type: 'CharacterSet', kind: 'word', negate: next === 'W' };
      }
      default: {
        if (isDigit(next)) {
          return { type: 'Character', value: Number(block.substring(1)) };
        }
        if (block.length > 2 && (next === 'p' || next === 'P')) {
          const propertySpec = block.substring(3, block.length - 1);
          return resolveUnicodeProperty(propertySpec, next === 'P');
        }
        return character(block.substring(1)); // TODO - Properly handle unicode
      }
    }
  }
  return character(block);
}

function blockToClassCharToken(block: string): CharacterRegexToken | CharacterSetRegexToken {
  if (block === '\\b') {
    return character('\b'); // backspace within classes
  }
  if (block === '\\B') {
    return character('B'); // only valid without the u and v flags, as an identity escape
  }
  return blockToCharToken(block);
}

/**
 * Build the alternatives corresponding to the received regex source, as many as its top-level | plus one
 */
function tokenizeAlternatives(
  regexSource: string,
  unicodeMode: boolean,
  unicodeSetsMode: boolean,
  groups: { lastIndex: number; named: Map<string, number> },
): AlternativeRegexToken[] {
  const alternatives: AlternativeRegexToken[] = [];
  let tokens: RegexToken[] = [];
  const blockMode = unicodeSetsMode ? TokenizerBlockMode.FullUnicodeSets : TokenizerBlockMode.Full;
  for (
    let index = 0, block = readFrom(regexSource, index, unicodeMode, blockMode);
    index !== regexSource.length;
    index += block.length, block = readFrom(regexSource, index, unicodeMode, blockMode)
  ) {
    const firstInBlock = block[0];
    switch (firstInBlock) {
      case '|': {
        alternatives.push({ type: 'Alternative', elements: tokens });
        tokens = [];
        break;
      }
      case '.': {
        tokens.push({ type: 'CharacterSet', kind: 'any' });
        break;
      }
      case '*':
      case '+': {
        const previous = safePop(tokens);
        const min = firstInBlock === '*' ? 0 : 1;
        tokens.push({ type: 'Quantifier', min, max: Number.POSITIVE_INFINITY, greedy: true, element: previous });
        break;
      }
      case '?': {
        const previous = safePop(tokens);
        if (previous.type === 'Quantifier') {
          previous.greedy = false;
          tokens.push(previous);
        } else {
          tokens.push({ type: 'Quantifier', min: 0, max: 1, greedy: true, element: previous });
        }
        break;
      }
      case '{': {
        if (block === '{') {
          tokens.push(character(block));
          break;
        }
        const previous = safePop(tokens);
        const quantifierText = block.substring(1, block.length - 1);
        const quantifierTokens = quantifierText.split(','); // at that point quantifierTokens.length is either 1 or 2 by construct
        const min = Number(quantifierTokens[0]);
        const max =
          quantifierTokens.length === 1
            ? min // {min}: exactly min repetitions, not less not more
            : quantifierTokens[1].length !== 0
              ? Number(quantifierTokens[1]) // {min,max}
              : Number.POSITIVE_INFINITY; // {min,}: anything >=min
        tokens.push({ type: 'Quantifier', min, max, greedy: true, element: previous });
        break;
      }
      case '[': {
        const blockContent = block.substring(1, block.length - 1);
        const subTokens: (
          | CharacterRegexToken
          | CharacterSetRegexToken
          | CharacterClassRangeRegexToken
          | ClassStringDisjunctionRegexToken
        )[] = [];
        let hasMultiCharacterStrings = false; // strings of \q{...} not made of exactly one character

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
            hasMultiCharacterStrings ||= strings.some((string) => string.elements.length !== 1);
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
              operand1Token.type === 'Character' &&
              newToken.type === 'Character' // Always true for unicode regexes: JavaScript engines forbids /[a-\d]/u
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
          if (hasMultiCharacterStrings) {
            throw new Error(`Unsupported unicode sets syntax found in ${JSON.stringify(block)}`);
          }
          tokens.push({ type: 'CharacterClass', negate, unicodeSets: true, elements: [], unicodeSetsSource: block });
          break;
        }
        tokens.push({ type: 'CharacterClass', negate, unicodeSets: unicodeSetsMode, elements: subTokens });
        break;
      }
      case '(': {
        const blockContent = block.substring(1, block.length - 1);
        if (blockContent[0] === '?') {
          if (blockContent[1] === ':') {
            const alternatives = tokenizeAlternatives(blockContent.substring(2), unicodeMode, unicodeSetsMode, groups);
            tokens.push({ type: 'Group', alternatives });
          } else if (blockContent[1] === '=' || blockContent[1] === '!') {
            const alternatives = tokenizeAlternatives(blockContent.substring(2), unicodeMode, unicodeSetsMode, groups);
            tokens.push({ type: 'Assertion', kind: 'lookahead', negate: blockContent[1] === '!', alternatives });
          } else if (blockContent[1] === '<' && (blockContent[2] === '=' || blockContent[2] === '!')) {
            const alternatives = tokenizeAlternatives(blockContent.substring(3), unicodeMode, unicodeSetsMode, groups);
            tokens.push({ type: 'Assertion', kind: 'lookbehind', negate: blockContent[2] === '!', alternatives });
          } else {
            const chunks = blockContent.split('>');
            if (chunks.length < 2 || chunks[0][1] !== '<') {
              throw new Error(`Unsupported regex content found at ${JSON.stringify(block)}`);
            }
            const groupIndex = ++groups.lastIndex;
            const name = chunks[0].substring(2);
            groups.named.set(name, groupIndex);
            const content = chunks.slice(1).join('>');
            const alternatives = tokenizeAlternatives(content, unicodeMode, unicodeSetsMode, groups);
            tokens.push({ type: 'CapturingGroup', name, alternatives });
          }
        } else {
          ++groups.lastIndex;
          const alternatives = tokenizeAlternatives(blockContent, unicodeMode, unicodeSetsMode, groups);
          tokens.push({ type: 'CapturingGroup', name: null, alternatives });
        }
        break;
      }
      default: {
        if (block === '^') {
          tokens.push({ type: 'Assertion', kind: 'start' });
        } else if (block === '$') {
          tokens.push({ type: 'Assertion', kind: 'end' });
        } else if (block === '\\b' || block === '\\B') {
          tokens.push({ type: 'Assertion', kind: 'word', negate: block === '\\B' });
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
  alternatives.push({ type: 'Alternative', elements: tokens });
  return alternatives;
}

/**
 * Build the AST corresponding to the passed instance of RegExp
 */
export function tokenizeRegex(regex: RegExp): RegexToken {
  const flags = [...regex.flags];
  const unicodeSetsMode = flags.indexOf('v') !== -1;
  const unicodeMode = unicodeSetsMode || flags.indexOf('u') !== -1;
  const groups = { lastIndex: 0, named: new Map<string, number>() };
  return { type: 'Pattern', alternatives: tokenizeAlternatives(regex.source, unicodeMode, unicodeSetsMode, groups) };
}
