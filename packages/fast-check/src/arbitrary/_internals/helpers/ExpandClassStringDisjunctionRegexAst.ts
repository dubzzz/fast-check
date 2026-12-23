import { stringify } from '../../../utils/stringify.js';
import type { GraphemeRange } from '../data/GraphemeRanges.js';
import type { RegexToken } from './TokenizeRegex.js';
import { classRanges, classSetOperands, classSource } from './UnicodePropertyArbitraryHelper.js';

type AlternativeRegexToken = Extract<RegexToken, { type: 'Alternative' }>;
type CharacterRegexToken = Extract<RegexToken, { type: 'Character' }>;
type StringAlternativeRegexToken = Extract<RegexToken, { type: 'ClassStringDisjunction' }>['alternatives'][number];

/**
 * As in the spec (ECMA-262, CompileAtom: https://tc39.es/ecma262/#sec-compileatom), longer strings come first, from
 * the longest to the shortest, then the single characters and finally the empty string, so that [a-e\q{xy|z|}]
 * becomes (?:xy|[a-ez]|) and [\q{a|bc|def}] becomes (?:def|bc|[a]).
 */
function stringsAndClassGroup(strings: AlternativeRegexToken[], classToken: RegexToken | undefined): RegexToken {
  // Strings of the same length end at the same place whichever comes first: the sort keeps their order of appearance
  const longerStrings = strings
    .filter((s) => s.elements.length !== 0)
    .sort((a, b) => b.elements.length - a.elements.length);
  const singleCharacters: AlternativeRegexToken[] =
    classToken !== undefined ? [{ type: 'Alternative', elements: [classToken] }] : [];
  const emptyStrings = strings.filter((s) => s.elements.length === 0);
  return { type: 'Group', alternatives: [...longerStrings, ...singleCharacters, ...emptyStrings] };
}

function classStrings(astNode: RegexToken): StringAlternativeRegexToken[] {
  switch (astNode.type) {
    case 'ClassStringDisjunction':
      return astNode.alternatives;
    case 'CharacterClass':
      return astNode.elements.flatMap((n) => classStrings(n));
    case 'ExpressionCharacterClass':
      return classStrings(astNode.expression);
    case 'ClassSubtraction':
    case 'ClassIntersection':
      return classSetOperands(astNode).flatMap((n) => classStrings(n));
    default:
      return [];
  }
}

function stringValue(string: StringAlternativeRegexToken): string {
  let value = '';
  for (const n of string.elements) {
    if (n.type !== 'Character') {
      throw new Error(`Unexpected member of a string of \\q{...}! Received: ${stringify(n)}`);
    }
    value += String.fromCodePoint(n.value);
  }
  return value;
}

function rangeToken([min, max]: GraphemeRange): RegexToken {
  const minToken: CharacterRegexToken = { type: 'Character', value: min };
  return min === max
    ? minToken
    : { type: 'CharacterClassRange', min: minToken, max: { type: 'Character', value: max } };
}

function classOfRanges(ranges: GraphemeRange[]): RegexToken {
  return { type: 'CharacterClass', negate: false, elements: ranges.map(rangeToken) };
}

function classOfMatchedCodePoints(
  astNode: Extract<RegexToken, { type: 'CharacterClass' | 'ExpressionCharacterClass' }>,
  flags: string,
): RegexToken {
  const ranges = classRanges(astNode, flags);
  if (ranges.length === 0) {
    throw new Error(`No character matches the class ${classSource(astNode, flags)}`);
  }
  return classOfRanges(ranges);
}

function expandUnicodeSetsClass(
  astNode: Extract<RegexToken, { type: 'CharacterClass' | 'ExpressionCharacterClass' }>,
  flags: string,
): RegexToken {
  const strings = classStrings(astNode);
  if (strings.length === 0) {
    return astNode;
  }
  const classRegex = new RegExp(`^${classSource(astNode, flags)}$`, flags);
  // For [[\q{ab|cd}x]&&[\q{ab}x]], strings are "ab", "cd" and "ab" again (x is a single character, not a string).
  // We don't push the second "ab": an intersection only keeps the strings written on both of its sides, so they
  // always come more than once. Pushing each copy would make "ab" two branches against one for x, so "ab" would be
  // generated 2/3 of the time instead of 1/2 as for the equivalent [x\q{ab}].
  const seen = new Set<string>();
  const containedStrings: AlternativeRegexToken[] = [];
  for (const string of strings) {
    if (string.elements.length === 1) {
      continue;
    }
    const value = stringValue(string);
    if (seen.has(value)) {
      continue;
    }
    seen.add(value);
    if (classRegex.test(value)) {
      containedStrings.push({ type: 'Alternative', elements: string.elements });
    }
  }
  if (containedStrings.length === 0) {
    return classOfMatchedCodePoints(astNode, flags);
  }
  const ranges = classRanges(astNode, flags);
  return stringsAndClassGroup(containedStrings, ranges.length !== 0 ? classOfRanges(ranges) : undefined);
}

/**
 * Replace a class holding string literals \q{...} by an equivalent version without them.
 * One-character strings become members of the class, others become alternatives to it.
 */
function expandClass(astNode: Extract<RegexToken, { type: 'CharacterClass' }>, flags: string): RegexToken {
  if (astNode.elements.some((n) => n.type === 'CharacterClass' || n.type === 'ExpressionCharacterClass')) {
    return expandUnicodeSetsClass(astNode, flags); // nested classes are run as a whole by the regex engine
  }
  if (!astNode.elements.some((n) => n.type === 'ClassStringDisjunction')) {
    return astNode;
  }
  const elements: RegexToken[] = [];
  const strings: AlternativeRegexToken[] = [];
  for (const element of astNode.elements) {
    if (element.type !== 'ClassStringDisjunction') {
      elements.push(element);
      continue;
    }
    for (const string of element.alternatives) {
      if (string.elements.length === 1) {
        elements.push(string.elements[0]);
      } else {
        strings.push({ type: 'Alternative', elements: string.elements });
      }
    }
  }
  const classToken: RegexToken = { ...astNode, elements };
  if (strings.length === 0) {
    return classToken; // only one-character strings
  }
  return stringsAndClassGroup(strings, elements.length !== 0 ? classToken : undefined);
}

function expandAlternative(astNode: AlternativeRegexToken, flags: string): AlternativeRegexToken {
  // oxlint-disable-next-line no-use-before-define
  const elements = astNode.elements.map((n) => expandClassStringDisjunctions(n, flags));
  return elements.some((n, index) => n !== astNode.elements[index]) ? { ...astNode, elements } : astNode;
}

function expandAlternatives(alternatives: AlternativeRegexToken[], flags: string): AlternativeRegexToken[] {
  let changed = false;
  const expanded: AlternativeRegexToken[] = [];
  for (const alternative of alternatives) {
    const expandedAlternative = expandAlternative(alternative, flags);
    changed ||= expandedAlternative !== alternative;
    const isOnlyClass =
      alternative.elements.length === 1 &&
      (alternative.elements[0].type === 'CharacterClass' ||
        alternative.elements[0].type === 'ExpressionCharacterClass');
    const [expandedElement] = expandedAlternative.elements;
    if (isOnlyClass && expandedElement.type === 'Group') {
      expanded.push(...expandedElement.alternatives);
    } else {
      expanded.push(expandedAlternative);
    }
  }
  return changed ? expanded : alternatives;
}

/**
 * Replace all the classes holding string literals \q{...} by their versions without them
 * @param astNode - The AST to be adapted
 * @param flags - Flags of the regex changing what classes match: i, u and v
 */
export function expandClassStringDisjunctions(astNode: RegexToken, flags: string): RegexToken {
  switch (astNode.type) {
    case 'Character':
    case 'CharacterSet':
    case 'CharacterClassRange':
    case 'Backreference':
      return astNode;
    case 'Quantifier': {
      const element = expandClassStringDisjunctions(astNode.element, flags);
      return element !== astNode.element ? { ...astNode, element } : astNode;
    }
    case 'Alternative':
      return expandAlternative(astNode, flags);
    case 'CharacterClass':
      return expandClass(astNode, flags);
    case 'ExpressionCharacterClass':
      return expandUnicodeSetsClass(astNode, flags);
    case 'ClassSubtraction':
    case 'ClassIntersection':
      return astNode;
    case 'Pattern':
    case 'Group':
    case 'CapturingGroup': {
      const alternatives = expandAlternatives(astNode.alternatives, flags);
      return alternatives !== astNode.alternatives ? { ...astNode, alternatives } : astNode;
    }
    case 'Assertion': {
      if (astNode.kind === 'lookahead' || astNode.kind === 'lookbehind') {
        const alternatives = expandAlternatives(astNode.alternatives, flags);
        return alternatives !== astNode.alternatives ? { ...astNode, alternatives } : astNode;
      }
      return astNode;
    }
    case 'ClassStringDisjunction':
      throw new Error('Wrongly defined AST tree, unexpected ClassStringDisjunction node found!');
    default: {
      const error: never = astNode;
      throw new Error(`Unsupported AST node! Got: ${stringify(error)}`);
    }
  }
}
