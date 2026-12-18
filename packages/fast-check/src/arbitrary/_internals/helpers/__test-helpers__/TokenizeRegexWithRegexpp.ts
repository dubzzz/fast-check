import { parseRegExpLiteral, visitRegExpAST } from '@eslint-community/regexpp';
import type { AST } from '@eslint-community/regexpp';
import type { RegexToken } from '../TokenizeRegex.js';

type CharRegexToken = Extract<RegexToken, { type: 'Char' }>;
type Context = { groups: AST.CapturingGroup[]; unicodeSetsMode: boolean };

/**
 * Reference implementation of tokenizeRegex for its tests: parse the regex with regexpp,
 * then convert the resulting AST into the tokens tokenizeRegex is expected to produce.
 *
 * The meaning of each token comes from regexpp (code points, ranges, groups, quantifiers...),
 * while the purely syntactic fields (kind, value, escaped...) mirror the choices of tokenizeRegex.
 */
export function tokenizeRegexWithRegexpp(regex: RegExp): RegexToken {
  const { pattern, flags } = parseRegExpLiteral(regex);
  const groups: AST.CapturingGroup[] = []; // in the order of their opening parenthesis
  visitRegExpAST(pattern, { onCapturingGroupEnter: (group) => groups.push(group) });
  return fromAlternatives(pattern.alternatives, { groups, unicodeSetsMode: flags.unicodeSets });
}

function fromAlternatives(alternatives: AST.Alternative[], context: Context): RegexToken {
  if (alternatives.length === 1) {
    return fromElements(alternatives[0].elements, context) ?? { type: 'Alternative', expressions: [] };
  }
  const tokens = alternatives.map((alternative) => fromElements(alternative.elements, context) ?? null);
  let disjunction: RegexToken = { type: 'Disjunction', left: tokens[0], right: tokens[1] };
  for (const token of tokens.slice(2)) {
    disjunction = { type: 'Disjunction', left: disjunction, right: token };
  }
  return disjunction;
}

function fromElements(elements: AST.Element[], context: Context): RegexToken | undefined {
  const tokens = elements.map((element) => fromElement(element, context));
  if (tokens.length <= 1) {
    return tokens[0];
  }
  return { type: 'Alternative', expressions: tokens };
}

function fromElement(node: AST.Element, context: Context): RegexToken {
  switch (node.type) {
    case 'Character':
      return fromCharacter(node);
    case 'CharacterSet':
      return fromCharacterSet(node);
    case 'CharacterClass':
    case 'ExpressionCharacterClass':
      return fromCharacterClass(node, context);
    case 'Assertion':
      return fromAssertion(node, context);
    case 'Group': {
      if (node.modifiers !== null) {
        throw new Error(`Unsupported modifiers in ${node.raw}`);
      }
      return { type: 'Group', capturing: false, expression: fromAlternatives(node.alternatives, context) };
    }
    case 'CapturingGroup': {
      const number = context.groups.indexOf(node) + 1;
      const expression = fromAlternatives(node.alternatives, context);
      if (node.name === null) {
        return { type: 'Group', capturing: true, number, expression };
      }
      const nameRaw = node.raw.substring(3, node.raw.indexOf('>'));
      return { type: 'Group', capturing: true, nameRaw, name: node.name, number, expression };
    }
    case 'Quantifier': {
      const quantifierRaw = node.raw.substring(node.element.raw.length, node.raw.length - (node.greedy ? 0 : 1));
      return {
        type: 'Repetition',
        expression: fromElement(node.element, context),
        quantifier:
          quantifierRaw === '*' || quantifierRaw === '+' || quantifierRaw === '?'
            ? { type: 'Quantifier', kind: quantifierRaw, greedy: node.greedy }
            : {
                type: 'Quantifier',
                kind: 'Range',
                greedy: node.greedy,
                from: node.min,
                to: node.max === Number.POSITIVE_INFINITY ? undefined : node.max,
              },
      };
    }
    case 'Backreference': {
      if (Array.isArray(node.resolved)) {
        throw new Error(`Unsupported ambiguous backreference ${node.raw}`);
      }
      if (typeof node.ref === 'number') {
        return { type: 'Backreference', kind: 'number', number: node.ref, reference: node.ref };
      }
      return {
        type: 'Backreference',
        kind: 'name',
        number: context.groups.indexOf(node.resolved) + 1,
        referenceRaw: node.raw.substring(3, node.raw.length - 1),
        reference: node.ref,
      };
    }
  }
}

function fromCharacter(node: AST.Character): CharRegexToken {
  const { raw, value: codePoint } = node;
  const symbol = String.fromCodePoint(codePoint);
  if (raw[0] !== '\\') {
    return { type: 'Char', kind: 'simple', symbol, value: raw, codePoint };
  }
  if (raw.length === 2 && (raw[1] === 'x' || raw[1] === 'u')) {
    return { type: 'Char', kind: 'simple', symbol, value: symbol, codePoint, escaped: true }; // eg.: \x not followed by two hex digits
  }
  switch (raw[1]) {
    case 'b': // backspace, only reachable within classes
      return { type: 'Char', kind: 'simple', symbol, value: symbol, codePoint };
    case 'c': // control letter, eg.: \cJ
    case 'f':
    case 'n':
    case 'r':
    case 't':
    case 'v':
      return { type: 'Char', kind: 'meta', symbol, value: raw, codePoint };
    case 'x':
      return { type: 'Char', kind: 'hex', symbol, value: raw, codePoint };
    case 'u':
      return raw[2] !== '{' && raw.length === 12
        ? { type: 'Char', kind: 'unicode', symbol, value: raw, codePoint, isSurrogatePair: true }
        : { type: 'Char', kind: 'unicode', symbol, value: raw, codePoint };
    default: {
      if (raw[1] >= '0' && raw[1] <= '7') {
        return { type: 'Char', kind: 'decimal', symbol, value: raw, codePoint }; // eg.: \0 or legacy octal escapes
      }
      return { type: 'Char', kind: 'simple', symbol, value: symbol, codePoint, escaped: true }; // identity escapes
    }
  }
}

function fromCharacterSet(node: AST.CharacterSet): RegexToken {
  switch (node.kind) {
    case 'any':
      return { type: 'Char', kind: 'meta', symbol: '.', value: '.', codePoint: Number.NaN };
    case 'digit':
    case 'space':
    case 'word':
      return { type: 'Char', kind: 'meta', symbol: undefined, value: node.raw, codePoint: Number.NaN };
    case 'property': {
      const negative = node.negate;
      if (node.raw.includes('=')) {
        // oxlint-disable-next-line typescript/no-non-null-assertion
        return {
          type: 'UnicodeProperty',
          name: node.key,
          value: node.value!,
          negative,
          shorthand: false,
          binary: false,
        };
      }
      if (node.value !== null) {
        const value = node.value;
        return { type: 'UnicodeProperty', name: 'General_Category', value, negative, shorthand: true, binary: false };
      }
      return { type: 'UnicodeProperty', name: node.key, value: node.key, negative, shorthand: false, binary: true };
    }
  }
}

function fromAssertion(node: AST.Assertion, context: Context): RegexToken {
  switch (node.kind) {
    case 'start':
      return { type: 'Assertion', kind: '^' };
    case 'end':
      return { type: 'Assertion', kind: '$' };
    case 'word': // word boundaries are tokenized as characters
      return { type: 'Char', kind: 'meta', symbol: undefined, value: node.raw, codePoint: Number.NaN };
    case 'lookahead':
    case 'lookbehind':
      return {
        type: 'Assertion',
        kind: node.kind === 'lookahead' ? 'Lookahead' : 'Lookbehind',
        negative: node.negate ? true : undefined,
        assertion: fromAlternatives(node.alternatives, context),
      };
  }
}

function fromClassRange(node: AST.CharacterClassRange): RegexToken {
  return { type: 'ClassRange', from: fromCharacter(node.min), to: fromCharacter(node.max) };
}

function fromCharacterClass(node: AST.CharacterClass | AST.ExpressionCharacterClass, context: Context): RegexToken {
  const negative = node.negate ? true : undefined;
  if (!context.unicodeSetsMode) {
    const expressions = (node as AST.ClassRangesCharacterClass).elements.map((element) =>
      element.type === 'CharacterClassRange' ? fromClassRange(element) : fromElement(element, context),
    );
    return { type: 'CharacterClass', expressions, negative };
  }
  if (
    node.type === 'ExpressionCharacterClass' ||
    node.elements.some((element) => element.type === 'CharacterClass' || element.type === 'ExpressionCharacterClass')
  ) {
    // Nested classes, differences and intersections: the class is kept as a whole for its code points,
    // the strings of \q{...} not made of exactly one character it contains are alternatives to it
    const unicodeSetsNode = node as AST.UnicodeSetsCharacterClass | AST.ExpressionCharacterClass;
    const classToken: RegexToken = { type: 'CharacterClass', expressions: [], unicodeSetsSource: node.raw };
    const strings: RegexToken[] = [];
    const seenStrings = new Set<string>();
    visitRegExpAST(unicodeSetsNode, {
      onStringAlternativeEnter: (string) => {
        const value = stringValue(string);
        if (string.elements.length !== 1 && !seenStrings.has(value) && unicodeSetsContains(unicodeSetsNode, value)) {
          seenStrings.add(value);
          strings.push({ type: 'Alternative', expressions: string.elements.map(fromCharacter) });
        }
      },
    });
    const branches =
      strings.length === 0 || unicodeSetsContainsSomeCodePoint(unicodeSetsNode) ? [classToken, ...strings] : strings;
    return branches.reduce((left, right) => ({ type: 'Disjunction', left, right }));
  }
  // String literals \q{ab|c|}: one-character strings are members of the class, others are alternatives to it
  const expressions: RegexToken[] = [];
  const alternatives: RegexToken[] = [];
  for (const element of node.elements) {
    if (element.type === 'ClassStringDisjunction') {
      for (const string of element.alternatives) {
        if (string.elements.length === 1) {
          expressions.push(fromCharacter(string.elements[0]));
        } else {
          alternatives.push({ type: 'Alternative', expressions: string.elements.map(fromCharacter) });
        }
      }
    } else if (element.type === 'CharacterClassRange') {
      expressions.push(fromClassRange(element));
    } else {
      expressions.push(fromElement(element, context));
    }
  }
  if (expressions.length !== 0 || alternatives.length === 0) {
    alternatives.unshift({ type: 'CharacterClass', expressions, negative });
  }
  return alternatives.reduce((left, right) => ({ type: 'Disjunction', left, right }));
}

type UnicodeSetsNode = AST.ClassSetOperand | AST.CharacterClassRange | AST.ClassIntersection | AST.ClassSubtraction;

function stringValue(string: AST.StringAlternative): string {
  return string.elements.map((char) => String.fromCodePoint(char.value)).join('');
}

const characterSetRegexes = new Map<string, RegExp>();

/**
 * Check if a node of a class in unicode sets mode contains a string, made of exactly one code point or not
 */
function unicodeSetsContains(node: UnicodeSetsNode, value: string): boolean {
  const codePoint = value.codePointAt(0);
  const isCodePoint = codePoint !== undefined && String.fromCodePoint(codePoint) === value;
  switch (node.type) {
    case 'Character':
      return value === String.fromCodePoint(node.value);
    case 'CharacterClassRange':
      return isCodePoint && codePoint >= node.min.value && codePoint <= node.max.value;
    case 'CharacterSet': {
      // \d, \s, \w and properties, possibly of strings
      let regex = characterSetRegexes.get(node.raw);
      if (regex === undefined) {
        regex = new RegExp(`^${node.raw}$`, 'v');
        characterSetRegexes.set(node.raw, regex);
      }
      return regex.test(value);
    }
    case 'ClassStringDisjunction':
      return node.alternatives.some((string) => stringValue(string) === value);
    case 'CharacterClass': {
      const contained = node.elements.some((element) => unicodeSetsContains(element, value));
      return node.negate ? isCodePoint && !contained : contained; // negated classes cannot contain strings
    }
    case 'ExpressionCharacterClass': {
      const contained = unicodeSetsContains(node.expression, value);
      return node.negate ? isCodePoint && !contained : contained; // negated classes cannot contain strings
    }
    case 'ClassIntersection':
      return unicodeSetsContains(node.left, value) && unicodeSetsContains(node.right, value);
    case 'ClassSubtraction':
      return unicodeSetsContains(node.left, value) && !unicodeSetsContains(node.right, value);
  }
}

/**
 * Check if a node of a class in unicode sets mode contains at least one code point, surrogates excluded
 */
function unicodeSetsContainsSomeCodePoint(node: UnicodeSetsNode): boolean {
  for (let codePoint = 0; codePoint <= 0x10ffff; codePoint = codePoint !== 0xd7ff ? codePoint + 1 : 0xe000) {
    if (unicodeSetsContains(node, String.fromCodePoint(codePoint))) {
      return true;
    }
  }
  return false;
}
