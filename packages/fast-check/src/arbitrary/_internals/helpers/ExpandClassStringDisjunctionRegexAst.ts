import { stringify } from '../../../utils/stringify.js';
import type { GraphemeRange } from '../data/GraphemeRanges.js';
import type { RegexToken } from './TokenizeRegex.js';
import { classSetOperands, unicodeSetsClassRanges, unicodeSetsClassSource } from './UnicodePropertyArbitraryHelper.js';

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

function hasPropertyOfStrings(astNode: RegexToken): boolean {
  switch (astNode.type) {
    case 'CharacterSet':
      return astNode.kind === 'property' && astNode.strings;
    case 'CharacterClass':
      return astNode.elements.some((n) => hasPropertyOfStrings(n));
    case 'ExpressionCharacterClass':
      return hasPropertyOfStrings(astNode.expression);
    case 'ClassSubtraction':
    case 'ClassIntersection':
      return classSetOperands(astNode).some((n) => hasPropertyOfStrings(n));
    default:
      return false;
  }
}

function matchesLoneSurrogate(astNode: RegexToken): boolean {
  const classRegex = new RegExp(`^${unicodeSetsClassSource(astNode)}$`, 'v');
  for (let codeUnit = 0xd800; codeUnit !== 0xe000; ++codeUnit) {
    if (classRegex.test(String.fromCharCode(codeUnit))) {
      return true;
    }
  }
  return false;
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

type Expanded = { astNode: RegexToken; possible: boolean };

function classOfMatchedCodePoints(
  astNode: Extract<RegexToken, { type: 'CharacterClass' | 'ExpressionCharacterClass' }>,
  emptyClasses: string[],
): Expanded {
  const ranges = unicodeSetsClassRanges(astNode);
  if (ranges.length === 0) {
    if (hasPropertyOfStrings(astNode) || matchesLoneSurrogate(astNode)) {
      throw new Error(`No character matches the class ${unicodeSetsClassSource(astNode)}`);
    }
    emptyClasses.push(unicodeSetsClassSource(astNode));
    return { astNode, possible: false };
  }
  return { astNode: classOfRanges(ranges), possible: true };
}

function expandUnicodeSetsClass(
  astNode: Extract<RegexToken, { type: 'CharacterClass' | 'ExpressionCharacterClass' }>,
  emptyClasses: string[],
): Expanded {
  const strings = classStrings(astNode);
  if (strings.length === 0) {
    return { astNode, possible: true };
  }
  const classRegex = new RegExp(`^${unicodeSetsClassSource(astNode)}$`, 'v');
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
    return classOfMatchedCodePoints(astNode, emptyClasses);
  }
  const ranges = unicodeSetsClassRanges(astNode);
  const classToken = ranges.length !== 0 ? classOfRanges(ranges) : undefined;
  return { astNode: stringsAndClassGroup(containedStrings, classToken), possible: true };
}

/**
 * Replace a class holding string literals \q{...} by an equivalent version without them.
 * One-character strings become members of the class, others become alternatives to it.
 */
function expandClass(astNode: Extract<RegexToken, { type: 'CharacterClass' }>, emptyClasses: string[]): Expanded {
  if (astNode.elements.some((n) => n.type === 'CharacterClass' || n.type === 'ExpressionCharacterClass')) {
    return expandUnicodeSetsClass(astNode, emptyClasses); // nested classes are run as a whole by the regex engine
  }
  if (!astNode.elements.some((n) => n.type === 'ClassStringDisjunction')) {
    return { astNode, possible: true };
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
    return { astNode: classToken, possible: true }; // only one-character strings
  }
  return { astNode: stringsAndClassGroup(strings, elements.length !== 0 ? classToken : undefined), possible: true };
}

function expandAlternative(
  astNode: AlternativeRegexToken,
  emptyClasses: string[],
): { astNode: AlternativeRegexToken; possible: boolean } {
  let changed = false;
  const elements: RegexToken[] = [];
  for (const element of astNode.elements) {
    // oxlint-disable-next-line no-use-before-define
    const expanded = expandNode(element, emptyClasses);
    if (!expanded.possible) {
      return { astNode, possible: false };
    }
    if (expanded.astNode !== element) {
      changed = true;
    }
    elements.push(expanded.astNode);
  }
  return { astNode: changed ? { ...astNode, elements } : astNode, possible: true };
}

function expandAlternatives(
  alternatives: AlternativeRegexToken[],
  emptyClasses: string[],
): { alternatives: AlternativeRegexToken[]; possible: boolean } {
  let changed = false;
  const expanded: AlternativeRegexToken[] = [];
  for (const alternative of alternatives) {
    const expandedAlternative = expandAlternative(alternative, emptyClasses);
    if (!expandedAlternative.possible) {
      changed = true;
      continue;
    }
    changed ||= expandedAlternative.astNode !== alternative;
    const isOnlyClass =
      alternative.elements.length === 1 &&
      (alternative.elements[0].type === 'CharacterClass' ||
        alternative.elements[0].type === 'ExpressionCharacterClass');
    const [expandedElement] = expandedAlternative.astNode.elements;
    if (isOnlyClass && expandedElement.type === 'Group') {
      expanded.push(...expandedElement.alternatives);
    } else {
      expanded.push(expandedAlternative.astNode);
    }
  }
  if (expanded.length === 0) {
    return { alternatives, possible: false };
  }
  return { alternatives: changed ? expanded : alternatives, possible: true };
}

function expandNode(astNode: RegexToken, emptyClasses: string[]): Expanded {
  switch (astNode.type) {
    case 'Character':
    case 'CharacterSet':
    case 'CharacterClassRange':
    case 'Backreference':
    case 'ClassSubtraction':
    case 'ClassIntersection':
      return { astNode, possible: true };
    case 'Quantifier': {
      const element = expandNode(astNode.element, emptyClasses);
      if (!element.possible) {
        return astNode.min === 0
          ? { astNode: { type: 'Group', alternatives: [{ type: 'Alternative', elements: [] }] }, possible: true }
          : { astNode, possible: false };
      }
      return {
        astNode: element.astNode !== astNode.element ? { ...astNode, element: element.astNode } : astNode,
        possible: true,
      };
    }
    case 'Alternative':
      return expandAlternative(astNode, emptyClasses);
    case 'CharacterClass':
      return expandClass(astNode, emptyClasses);
    case 'ExpressionCharacterClass':
      return expandUnicodeSetsClass(astNode, emptyClasses);
    case 'Pattern':
    case 'Group':
    case 'CapturingGroup': {
      const { alternatives, possible } = expandAlternatives(astNode.alternatives, emptyClasses);
      return { astNode: alternatives !== astNode.alternatives ? { ...astNode, alternatives } : astNode, possible };
    }
    case 'Assertion': {
      if (astNode.kind === 'lookahead' || astNode.kind === 'lookbehind') {
        const { alternatives, possible } = expandAlternatives(astNode.alternatives, emptyClasses);
        if (!possible && astNode.negate) {
          return { astNode: { type: 'Group', alternatives: [{ type: 'Alternative', elements: [] }] }, possible: true };
        }
        return { astNode: alternatives !== astNode.alternatives ? { ...astNode, alternatives } : astNode, possible };
      }
      return { astNode, possible: true };
    }
    case 'ClassStringDisjunction':
      throw new Error('Wrongly defined AST tree, unexpected ClassStringDisjunction node found!');
    default: {
      const error: never = astNode;
      throw new Error(`Unsupported AST node! Got: ${stringify(error)}`);
    }
  }
}

/**
 * Replace all the classes holding string literals \q{...} by their versions without them
 * @param astNode - The AST to be adapted
 */
export function expandClassStringDisjunctions(astNode: RegexToken): RegexToken {
  const emptyClasses: string[] = [];
  const expanded = expandNode(astNode, emptyClasses);
  if (!expanded.possible) {
    throw new Error(`No character matches the class ${emptyClasses[0]}`);
  }
  return expanded.astNode;
}
