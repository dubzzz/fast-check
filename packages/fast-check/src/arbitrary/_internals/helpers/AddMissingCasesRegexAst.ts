import type { GraphemeRange } from '../data/GraphemeRanges.js';
import { rangeToken } from './ExpandClassStringDisjunctionRegexAst.js';
import type { RegexToken } from './TokenizeRegex.js';
import { classSetOperands, unicodeSetsClassSource } from './UnicodePropertyArbitraryHelper.js';

/** Flag of the regex among u and v, if any: the characters being equivalent with the flag i depend on it */
export type UnicodeFlag = '' | 'u' | 'v';

type AlternativeRegexToken = Extract<RegexToken, { type: 'Alternative' }>;
type CharacterClassRegexToken = Extract<RegexToken, { type: 'CharacterClass' }>;
type CharacterSetRegexToken = Extract<RegexToken, { type: 'CharacterSet' }>;
type ClassStringDisjunctionRegexToken = Extract<RegexToken, { type: 'ClassStringDisjunction' }>;
type ExpressionCharacterClassRegexToken = Extract<RegexToken, { type: 'ExpressionCharacterClass' }>;

const casedCharsCache = new Map<number, string>();

/**
 * All the characters having several cases, ordered by code point
 */
function casedChars(unicodeFlag: UnicodeFlag): string {
  const lastCodePoint = unicodeFlag === '' ? 0xffff : 0x1ffff; // none in the next planes
  let chars = casedCharsCache.get(lastCodePoint);
  if (chars === undefined) {
    const casedRegex = /^\p{Changes_When_Casemapped}$/u;
    chars = '';
    for (let cp = 0; cp <= lastCodePoint; ++cp) {
      const char = String.fromCodePoint(cp);
      if (casedRegex.test(char)) {
        chars += char;
      }
    }
    casedCharsCache.set(lastCodePoint, chars);
  }
  return chars;
}

function memberSource(astNode: RegexToken, unicodeFlag: UnicodeFlag): string {
  if (astNode.type === 'CharacterClassRange') {
    return `${memberSource(astNode.min, unicodeFlag)}-${memberSource(astNode.max, unicodeFlag)}`;
  }
  if (astNode.type === 'Character' && unicodeFlag === '') {
    return `\\u${astNode.value.toString(16).padStart(4, '0')}`; // \u{61} needs the u or v flag
  }
  return unicodeSetsClassSource(astNode);
}

/**
 * Code points only matched by a class made of these members when the flag i is set, ordered.
 * We rely on the regex engine to find them: s and ſ are the same letter with the flags iu, but not with i alone.
 */
function missingCodePoints(members: RegexToken[], unicodeFlag: UnicodeFlag): number[] {
  const source = `[${members.map((n) => memberSource(n, unicodeFlag)).join('')}]`;
  const missingChars = casedChars(unicodeFlag)
    .replace(new RegExp(source, `g${unicodeFlag}`), '')
    .match(new RegExp(source, `gi${unicodeFlag}`));
  // oxlint-disable-next-line typescript/no-non-null-assertion
  return missingChars !== null ? missingChars.map((c) => c.codePointAt(0)!) : [];
}

/**
 * Same as missingCodePoints, but as members to be added to the class: the range A-Z for a-z
 */
function missingMembers(members: RegexToken[], unicodeFlag: UnicodeFlag): RegexToken[] {
  const ranges: GraphemeRange[] = [];
  for (const cp of missingCodePoints(members, unicodeFlag)) {
    const lastRange = ranges[ranges.length - 1];
    if (lastRange !== undefined && lastRange[1] === cp - 1) {
      lastRange[1] = cp;
    } else {
      ranges.push([cp, cp]);
    }
  }
  return ranges.map(rangeToken);
}

/**
 * Whether a negated set rejects all the cases of the characters it excludes: \W with u or v, \P{...} with v.
 * On the contrary, /\P{Lu}/iu accepts A because it accepts a.
 */
function rejectsAllCases(astNode: CharacterSetRegexToken, unicodeFlag: UnicodeFlag): boolean {
  switch (astNode.kind) {
    case 'word':
      return astNode.negate && unicodeFlag !== '';
    case 'property':
      return astNode.negate && unicodeFlag === 'v';
    default:
      return false;
  }
}

function addMissingCasesToClass(astNode: CharacterClassRegexToken, unicodeFlag: UnicodeFlag): CharacterClassRegexToken {
  const members: RegexToken[] = []; // the ones having their missing cases added at the end of the class
  const elements = astNode.elements.map((n) => {
    if (
      n.type === 'Character' ||
      n.type === 'CharacterClassRange' ||
      (n.type === 'CharacterSet' && !rejectsAllCases(n, unicodeFlag))
    ) {
      members.push(n);
      return n;
    }
    // oxlint-disable-next-line no-use-before-define
    return addMissingCases(n, unicodeFlag);
  });
  const missing = missingMembers(members, unicodeFlag);
  // All the members of a class are equally likely: in [a-zA-Zſ], ſ would come as often as a-z. With u or v, we nest the
  // missing cases as all the characters of a class with nested ones are equally likely. We don't for the properties of
  // strings, such as \p{RGI_Emoji}: a class with nested ones only produces single characters.
  const nestMissing =
    missing.length !== 0 &&
    unicodeFlag !== '' &&
    !astNode.negate &&
    members.some((n) => n.type !== 'Character') &&
    !members.some((n) => n.type === 'CharacterSet' && n.kind === 'property' && n.strings);
  return {
    ...astNode,
    elements: nestMissing
      ? [...elements, { type: 'CharacterClass', negate: false, elements: missing }]
      : [...elements, ...missing],
  };
}

function classWithMissingCases(astNode: RegexToken, negate: boolean, unicodeFlag: UnicodeFlag): RegexToken | undefined {
  const extended = addMissingCasesToClass({ type: 'CharacterClass', negate, elements: [astNode] }, unicodeFlag);
  return extended.elements.length !== 1 ? extended : undefined;
}

function addMissingCasesToSet(astNode: CharacterSetRegexToken, unicodeFlag: UnicodeFlag): RegexToken {
  if (astNode.kind === 'any') {
    return astNode;
  }
  const extended = rejectsAllCases(astNode, unicodeFlag)
    ? classWithMissingCases({ ...astNode, negate: false }, true, unicodeFlag) // \W becomes [^\wſ\u{212a}]
    : classWithMissingCases(astNode, false, unicodeFlag);
  return extended ?? astNode;
}

function addMissingCasesToOperation(astNode: ExpressionCharacterClassRegexToken, unicodeFlag: UnicodeFlag): RegexToken {
  const { type } = astNode.expression;
  const expression = classSetOperands(astNode.expression)
    // oxlint-disable-next-line no-use-before-define
    .map((n) => addMissingCases(n, unicodeFlag))
    .reduce((left, right) => ({ type, left, right })) as ExpressionCharacterClassRegexToken['expression'];
  return { ...astNode, expression };
}

/**
 * \q{a} becomes \q{A|a}. Doing the same for \q{abc} would require 8 strings, and more for longer ones: we replace each
 * of its characters by a class with all its cases instead. Cases are ordered: \q{abc} and \q{ABC} become the same.
 */
function addMissingCasesToStrings(astNode: ClassStringDisjunctionRegexToken, unicodeFlag: UnicodeFlag): RegexToken {
  const allCases = (character: RegexToken): RegexToken[] => {
    const codePoints = missingCodePoints([character], unicodeFlag);
    if (character.type === 'Character') {
      codePoints.push(character.value);
    }
    return codePoints.sort((a, b) => a - b).map((value) => ({ type: 'Character', value }));
  };
  const alternatives = astNode.alternatives.flatMap((string) =>
    string.elements.length === 1
      ? allCases(string.elements[0]).map((n) => ({ ...string, elements: [n] }))
      : {
          ...string,
          elements: string.elements.map((n): RegexToken => ({
            type: 'CharacterClass',
            negate: false,
            elements: allCases(n),
          })),
        },
  );
  return { ...astNode, alternatives };
}

function addMissingCasesToAlternatives(
  alternatives: AlternativeRegexToken[],
  unicodeFlag: UnicodeFlag,
): AlternativeRegexToken[] {
  return alternatives.map((alternative) => ({
    ...alternative,
    // oxlint-disable-next-line no-use-before-define
    elements: alternative.elements.map((n) => addMissingCases(n, unicodeFlag)),
  }));
}

/**
 * Revamp the regex token tree of a regex having the flag i into one matching the same strings without it:
 * the tree of /[a-z]b/i becomes the one of /[a-zA-Z][bB]/.
 *
 * @param astNode - The AST to be adapted
 * @param unicodeFlag - The flag of the regex among u and v, if any
 */
export function addMissingCases(astNode: RegexToken, unicodeFlag: UnicodeFlag): RegexToken {
  switch (astNode.type) {
    case 'Character':
    case 'CharacterClassRange':
      return classWithMissingCases(astNode, false, unicodeFlag) ?? astNode;
    case 'CharacterSet':
      return addMissingCasesToSet(astNode, unicodeFlag);
    case 'CharacterClass':
      return addMissingCasesToClass(astNode, unicodeFlag);
    case 'ExpressionCharacterClass':
      return addMissingCasesToOperation(astNode, unicodeFlag);
    case 'ClassStringDisjunction':
      return addMissingCasesToStrings(astNode, unicodeFlag);
    case 'Quantifier':
      return { ...astNode, element: addMissingCases(astNode.element, unicodeFlag) };
    case 'Pattern':
    case 'Group':
    case 'CapturingGroup':
      return { ...astNode, alternatives: addMissingCasesToAlternatives(astNode.alternatives, unicodeFlag) };
    case 'Assertion':
      return astNode.kind === 'lookahead' || astNode.kind === 'lookbehind'
        ? { ...astNode, alternatives: addMissingCasesToAlternatives(astNode.alternatives, unicodeFlag) }
        : astNode;
    case 'Alternative': // Unreachable, handled by addMissingCasesToAlternatives
    case 'ClassSubtraction': // Unreachable, handled by addMissingCasesToOperation
    case 'ClassIntersection': // Unreachable, handled by addMissingCasesToOperation
    case 'Backreference':
      return astNode;
  }
}
