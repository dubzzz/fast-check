import type * as RegexAst from './RegexAst.js';
import { resolveUnicodeProperty } from './UnicodePropertyData.js';

type ParserState = {
  source: string;
  index: number; // index of the next character to be read in source
  unicodeMode: boolean; // u or v flag
  unicodeSetsMode: boolean; // v flag
  groupNames: (string | null)[]; // one entry per capturing group of the whole pattern, null for unnamed ones
};

const quantifierRegex = /\{(\d+)(,(\d*))?\}/y;
const hexDigitsRegex = /^[\dA-Fa-f]+$/;
const groupNameEscapeRegex = /\\u(?:\{([\dA-Fa-f]+)\}|([\dA-Fa-f]{4}))/g;
const escapeKinds = ['digit', 'space', 'word'] as const;

function isDigit(char: string | undefined): boolean {
  return char !== undefined && char >= '0' && char <= '9';
}

function isOctalDigit(char: string | undefined): boolean {
  return char !== undefined && char >= '0' && char <= '7';
}

function isAsciiLetter(char: string | undefined): boolean {
  return char !== undefined && ((char >= 'a' && char <= 'z') || (char >= 'A' && char <= 'Z'));
}

/**
 * Value of the length hexadecimal digits starting at from, -1 if there are not enough of them
 */
function hexValueAt(source: string, from: number, length: number): number {
  const digits = source.substring(from, from + length);
  return digits.length === length && hexDigitsRegex.test(digits) ? Number.parseInt(digits, 16) : -1;
}

/**
 * Group names may contain unicode escapes, eg.: (?<\u0061>...) is a group named a
 */
function decodeGroupName(rawName: string): string {
  return rawName.replace(groupNameEscapeRegex, (_, codePoint: string | undefined, codeUnit: string | undefined) =>
    String.fromCodePoint(Number.parseInt(codePoint ?? codeUnit ?? '', 16)),
  );
}

/**
 * Collect the names of all the capturing groups of the pattern, before parsing it:
 * whether \1 or \k<name> are backreferences depends on the groups declared anywhere in the pattern
 */
function scanGroupNames(source: string, unicodeSetsMode: boolean): (string | null)[] {
  const groupNames: (string | null)[] = [];
  let classDepth = 0;
  for (let index = 0; index < source.length; ++index) {
    const char = source[index];
    if (char === '\\') {
      index += 1;
    } else if (char === '[') {
      classDepth = unicodeSetsMode || classDepth === 0 ? classDepth + 1 : classDepth; // nested classes only with v
    } else if (char === ']') {
      classDepth = classDepth !== 0 ? classDepth - 1 : 0;
    } else if (char === '(' && classDepth === 0) {
      if (source[index + 1] !== '?') {
        groupNames.push(null);
      } else if (source[index + 2] === '<' && source[index + 3] !== '=' && source[index + 3] !== '!') {
        groupNames.push(decodeGroupName(source.substring(index + 3, source.indexOf('>', index + 3))));
      }
    }
  }
  return groupNames;
}

function consume(state: ParserState, expected: string): void {
  if (state.source[state.index] !== expected) {
    throw new Error(`Expected ${JSON.stringify(expected)} at index ${state.index} of ${JSON.stringify(state.source)}`);
  }
  state.index += 1;
}

/**
 * Read a code point (code unit without u and v flags) as is
 */
function readSourceCharacter(state: ParserState): number {
  // oxlint-disable-next-line typescript/no-non-null-assertion
  const value = state.unicodeMode ? state.source.codePointAt(state.index)! : state.source.charCodeAt(state.index);
  state.index += value > 0xffff ? 2 : 1;
  return value;
}

/**
 * Read the escaped character starting at the backslash, eg.: \n, \x41, \u{1f431}, \cJ, \0, \101 (legacy octal), \$
 */
function readEscapedCharacter(state: ParserState, inClass: boolean): number {
  const { source, index, unicodeMode } = state;
  const next = source[index + 1];
  const controlEscapeIndex = 'fnrtvb'.indexOf(next); // \b only reaches this point in classes
  if (controlEscapeIndex !== -1) {
    state.index += 2;
    return '\f\n\r\t\v\b'.charCodeAt(controlEscapeIndex);
  }
  if (next === 'c') {
    const control = source[index + 2];
    if (isAsciiLetter(control) || (inClass && !unicodeMode && (isDigit(control) || control === '_'))) {
      state.index += 3;
      return control.charCodeAt(0) % 32;
    }
    state.index += 1;
    return 0x5c; // invalid control escapes, such as \c1, are a backslash followed by the c character
  }
  if (next === 'x') {
    const value = hexValueAt(source, index + 2, 2);
    if (value !== -1) {
      state.index += 4;
      return value;
    }
  }
  if (next === 'u') {
    if (unicodeMode && source[index + 2] === '{') {
      const end = source.indexOf('}', index + 3);
      state.index = end + 1;
      return Number.parseInt(source.substring(index + 3, end), 16);
    }
    const value = hexValueAt(source, index + 2, 4);
    if (value !== -1) {
      state.index += 6;
      const trail = source[index + 6] === '\\' && source[index + 7] === 'u' ? hexValueAt(source, index + 8, 4) : -1;
      if (unicodeMode && value >= 0xd800 && value <= 0xdbff && trail >= 0xdc00 && trail <= 0xdfff) {
        state.index += 6;
        return (value - 0xd800) * 0x400 + (trail - 0xdc00) + 0x10000;
      }
      return value;
    }
  }
  if (!unicodeMode && isOctalDigit(next)) {
    // Legacy octal escape: up to three octal digits, as long as their value does not exceed 0o377
    const end = index + (next <= '3' ? 4 : 3);
    for (state.index = index + 2; state.index !== end && isOctalDigit(source[state.index]); ++state.index) {
      // no-op
    }
    return Number.parseInt(source.substring(index + 1, state.index), 8);
  }
  if (next === '0') {
    state.index += 2;
    return 0;
  }
  // Identity escape, eg.: \$ or \/ (or any character other than c and k without u and v flags)
  state.index += 1;
  return readSourceCharacter(state);
}

/**
 * Read an escape starting at the backslash, except the ones specific to the context it appears in:
 * \b, \B, \k<name> and backreferences outside of classes, \q{...} in classes
 */
function readEscape(
  state: ParserState,
  inClass: boolean,
): RegexAst.Character | RegexAst.EscapeCharacterSet | RegexAst.UnicodePropertyCharacterSet {
  const { source, index } = state;
  const next = source[index + 1];
  const escapeIndex = 'dswDSW'.indexOf(next);
  if (escapeIndex !== -1) {
    state.index += 2;
    return { type: 'CharacterSet', kind: escapeKinds[escapeIndex % 3], negate: escapeIndex >= 3 };
  }
  if ((next === 'p' || next === 'P') && state.unicodeMode) {
    const end = source.indexOf('}', index + 3);
    state.index = end + 1;
    return resolveUnicodeProperty(source.substring(index + 3, end), next === 'P');
  }
  return { type: 'Character', value: readEscapedCharacter(state, inClass) };
}

function readCharacter(state: ParserState): RegexAst.Character {
  return { type: 'Character', value: readSourceCharacter(state) };
}

/**
 * Read a class without the v flag, eg.: [a-z\d]
 */
function readClassRanges(state: ParserState): RegexAst.CharacterClass {
  const { source } = state;
  consume(state, '[');
  const negate = source[state.index] === '^';
  state.index += negate ? 1 : 0;
  const elements: RegexAst.CharacterClassElement[] = [];
  while (state.index < source.length && source[state.index] !== ']') {
    const min = source[state.index] === '\\' ? readEscape(state, true) : readCharacter(state);
    if (source[state.index] !== '-' || source[state.index + 1] === ']' || state.index + 1 === source.length) {
      elements.push(min);
      continue;
    }
    state.index += 1;
    const max = source[state.index] === '\\' ? readEscape(state, true) : readCharacter(state);
    if (min.type === 'Character' && max.type === 'Character') {
      elements.push({ type: 'CharacterClassRange', min, max });
    } else {
      elements.push(min, { type: 'Character', value: 0x2d }, max); // eg.: [\w-z] is not a range, only allowed without u flag
    }
  }
  consume(state, ']');
  return { type: 'CharacterClass', unicodeSets: false, negate, elements };
}

/**
 * Read a string literal of a class with the v flag, eg.: \q{abc|d}
 */
function readClassStringDisjunction(state: ParserState): RegexAst.ClassStringDisjunction {
  const { source } = state;
  state.index += 2; // \q
  consume(state, '{');
  const alternatives: RegexAst.StringAlternative[] = [{ type: 'StringAlternative', elements: [] }];
  while (state.index < source.length && source[state.index] !== '}') {
    if (source[state.index] === '|') {
      state.index += 1;
      alternatives.push({ type: 'StringAlternative', elements: [] });
    } else {
      const value = source[state.index] === '\\' ? readEscapedCharacter(state, true) : readSourceCharacter(state);
      alternatives[alternatives.length - 1].elements.push({ type: 'Character', value });
    }
  }
  consume(state, '}');
  return { type: 'ClassStringDisjunction', alternatives };
}

function readClassSetOperand(state: ParserState): RegexAst.ClassSetOperand {
  const { source, index } = state;
  if (source[index] === '[') {
    // oxlint-disable-next-line no-use-before-define
    return readClassSetExpression(state);
  }
  if (source[index] === '\\') {
    return source[index + 1] === 'q' ? readClassStringDisjunction(state) : readEscape(state, true);
  }
  return readCharacter(state);
}

function readClassSetOperation(
  state: ParserState,
  first: RegexAst.ClassSetOperand,
  operator: '&&' | '--',
): RegexAst.ClassIntersection | RegexAst.ClassSubtraction {
  const type = operator === '&&' ? 'ClassIntersection' : 'ClassSubtraction';
  let left: RegexAst.ClassIntersection | RegexAst.ClassSubtraction | RegexAst.ClassSetOperand = first;
  do {
    state.index += 2;
    left = { type, left, right: readClassSetOperand(state) } as RegexAst.ClassIntersection | RegexAst.ClassSubtraction;
  } while (state.source.startsWith(operator, state.index));
  return left;
}

function readCharacterOperand(state: ParserState): RegexAst.Character {
  const operand = readClassSetOperand(state);
  if (operand.type !== 'Character') {
    throw new Error(`Expected a character at index ${state.index} of ${JSON.stringify(state.source)}`);
  }
  return operand;
}

/**
 * Read a class with the v flag, eg.: [\p{L}--[a-z]] or [a-z\q{abc}]
 */
function readClassSetExpression(state: ParserState): RegexAst.CharacterClass | RegexAst.ExpressionCharacterClass {
  const { source } = state;
  consume(state, '[');
  const negate = source[state.index] === '^';
  state.index += negate ? 1 : 0;
  const elements: RegexAst.CharacterClassElement[] = [];
  while (state.index < source.length && source[state.index] !== ']') {
    const operand = readClassSetOperand(state);
    const operator = source.substring(state.index, state.index + 2);
    if (elements.length === 0 && (operator === '&&' || operator === '--')) {
      const expression = readClassSetOperation(state, operand, operator);
      consume(state, ']');
      return { type: 'ExpressionCharacterClass', negate, expression };
    }
    if (operand.type === 'Character' && source[state.index] === '-') {
      state.index += 1;
      elements.push({ type: 'CharacterClassRange', min: operand, max: readCharacterOperand(state) });
    } else {
      elements.push(operand);
    }
  }
  consume(state, ']');
  return { type: 'CharacterClass', unicodeSets: true, negate, elements };
}

/**
 * Read an escape outside of classes
 */
function readAtomEscape(
  state: ParserState,
):
  | RegexAst.WordBoundaryAssertion
  | RegexAst.Backreference
  | RegexAst.Character
  | RegexAst.EscapeCharacterSet
  | RegexAst.UnicodePropertyCharacterSet {
  const { source, index, groupNames } = state;
  const next = source[index + 1];
  if (next === 'b' || next === 'B') {
    state.index += 2;
    return { type: 'Assertion', kind: 'word', negate: next === 'B' };
  }
  if (next === 'k' && (state.unicodeMode || groupNames.some((name) => name !== null))) {
    const end = source.indexOf('>', index + 3);
    const ref = decodeGroupName(source.substring(index + 3, end));
    state.index = end + 1;
    return { type: 'Backreference', ref, ambiguous: groupNames.filter((name) => name === ref).length !== 1 };
  }
  if (next >= '1' && next <= '9') {
    let end = index + 2;
    while (isDigit(source[end])) {
      ++end;
    }
    const ref = Number(source.substring(index + 1, end));
    if (state.unicodeMode || ref <= groupNames.length) {
      state.index = end;
      return { type: 'Backreference', ref, ambiguous: false };
    }
    // Without u and v flags, \N is only a backreference if the pattern has at least N groups: legacy octal escape otherwise
  }
  return readEscape(state, false);
}

function readGroup(
  state: ParserState,
): RegexAst.Group | RegexAst.CapturingGroup | RegexAst.LookaheadAssertion | RegexAst.LookbehindAssertion {
  const { source, index } = state;
  if (source[index + 1] !== '?') {
    state.index += 1;
    // oxlint-disable-next-line no-use-before-define
    const alternatives = readDisjunction(state);
    consume(state, ')');
    return { type: 'CapturingGroup', name: null, alternatives };
  }
  const groupKind = source.substring(index + 2, index + (source[index + 2] === '<' ? 4 : 3));
  switch (groupKind) {
    case ':':
    case '=':
    case '!':
    case '<=':
    case '<!': {
      state.index += 2 + groupKind.length;
      // oxlint-disable-next-line no-use-before-define
      const alternatives = readDisjunction(state);
      consume(state, ')');
      if (groupKind === ':') {
        return { type: 'Group', modifiers: null, alternatives };
      }
      const negate = groupKind.endsWith('!');
      return groupKind[0] === '<'
        ? { type: 'Assertion', kind: 'lookbehind', negate, alternatives }
        : { type: 'Assertion', kind: 'lookahead', negate, alternatives };
    }
  }
  if (groupKind[0] !== '<') {
    throw new Error(`Unsupported group found at index ${index} of ${JSON.stringify(source)}`); // eg.: modifiers (?i:...)
  }
  const end = source.indexOf('>', index + 3);
  const name = decodeGroupName(source.substring(index + 3, end));
  state.index = end + 1;
  // oxlint-disable-next-line no-use-before-define
  const alternatives = readDisjunction(state);
  consume(state, ')');
  return { type: 'CapturingGroup', name, alternatives };
}

/**
 * Read an element and its quantifier if any, eg.: a, a+, (ab){2,3}?, ^ or \b
 */
function readElement(state: ParserState): RegexAst.Element {
  const { source } = state;
  let element: RegexAst.QuantifiableElement | RegexAst.Assertion;
  switch (source[state.index]) {
    case '^':
    case '$':
      element = { type: 'Assertion', kind: source[state.index] === '^' ? 'start' : 'end' };
      state.index += 1;
      break;
    case '.':
      element = { type: 'CharacterSet', kind: 'any' };
      state.index += 1;
      break;
    case '(':
      element = readGroup(state);
      break;
    case '[':
      element = state.unicodeSetsMode ? readClassSetExpression(state) : readClassRanges(state);
      break;
    case '\\':
      element = readAtomEscape(state);
      break;
    default:
      element = readCharacter(state); // including ], { and } without u and v flags
      break;
  }
  if (element.type === 'Assertion' && element.kind !== 'lookahead') {
    return element; // only lookaheads can be quantified, and only without u and v flags
  }
  let min: number;
  let max: number;
  quantifierRegex.lastIndex = state.index;
  const braces = quantifierRegex.exec(source);
  if (braces !== null) {
    min = Number(braces[1]);
    max = braces[2] === undefined ? min : braces[3] !== '' ? Number(braces[3]) : Number.POSITIVE_INFINITY;
    state.index += braces[0].length;
  } else {
    const quantifierIndex = '*+?'.indexOf(source[state.index]);
    if (quantifierIndex === -1) {
      return element; // no quantifier
    }
    min = quantifierIndex === 1 ? 1 : 0;
    max = quantifierIndex === 2 ? 1 : Number.POSITIVE_INFINITY;
    state.index += 1;
  }
  const greedy = source[state.index] !== '?';
  state.index += greedy ? 0 : 1;
  return { type: 'Quantifier', min, max, greedy, element };
}

function readAlternative(state: ParserState): RegexAst.Alternative {
  const { source } = state;
  const elements: RegexAst.Element[] = [];
  while (state.index < source.length && source[state.index] !== '|' && source[state.index] !== ')') {
    elements.push(readElement(state));
  }
  return { type: 'Alternative', elements };
}

function readDisjunction(state: ParserState): RegexAst.Alternative[] {
  const alternatives = [readAlternative(state)];
  while (state.source[state.index] === '|') {
    state.index += 1;
    alternatives.push(readAlternative(state));
  }
  return alternatives;
}

/**
 * Build the AST corresponding to the passed instance of RegExp.
 *
 * The AST has the same structure as the one built by regexpp,
 * without the metadata attached to its nodes (see RegexAst for more details).
 */
export function tokenizeRegex(regex: RegExp): RegexAst.Pattern {
  const flags = regex.flags;
  const unicodeSetsMode = flags.includes('v');
  const source = regex.source;
  const state: ParserState = {
    source,
    index: 0,
    unicodeMode: unicodeSetsMode || flags.includes('u'),
    unicodeSetsMode,
    groupNames: scanGroupNames(source, unicodeSetsMode),
  };
  const alternatives = readDisjunction(state);
  if (state.index !== source.length) {
    throw new Error(`Unexpected character at index ${state.index} of ${JSON.stringify(source)}`);
  }
  return { type: 'Pattern', alternatives };
}
