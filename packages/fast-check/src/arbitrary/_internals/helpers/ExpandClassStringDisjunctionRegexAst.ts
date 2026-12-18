import { stringify } from '../../../utils/stringify.js';
import type { RegexToken } from './TokenizeRegex.js';
import { unicodeSetsClassSource } from './UnicodePropertyArbitraryHelper.js';

type AlternativeRegexToken = Extract<RegexToken, { type: 'Alternative' }>;

function hasMultiCharacterStrings(astNode: RegexToken): boolean {
  switch (astNode.type) {
    case 'ClassStringDisjunction':
      return astNode.alternatives.some((string) => string.elements.length !== 1);
    case 'CharacterClass':
      return astNode.elements.some((n) => hasMultiCharacterStrings(n));
    case 'ExpressionCharacterClass':
      return hasMultiCharacterStrings(astNode.expression);
    case 'ClassSubtraction':
    case 'ClassIntersection':
      return hasMultiCharacterStrings(astNode.left) || hasMultiCharacterStrings(astNode.right);
    default:
      return false;
  }
}

function rejectMultiCharacterStrings<T extends RegexToken>(astNode: T): T {
  if (hasMultiCharacterStrings(astNode)) {
    throw new Error(`Unsupported unicode sets syntax found in ${unicodeSetsClassSource(astNode)}`);
  }
  return astNode;
}

/** Replace a class holding string literals \q{...} by an equivalent version without them */
function expandClass(astNode: Extract<RegexToken, { type: 'CharacterClass' }>): RegexToken {
  if (astNode.elements.some((n) => n.type === 'CharacterClass' || n.type === 'ExpressionCharacterClass')) {
    return rejectMultiCharacterStrings(astNode); // nested classes are run as a whole by the regex engine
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
  const classAlternative: AlternativeRegexToken = { type: 'Alternative', elements: [classToken] };
  const alternatives = elements.length !== 0 ? [classAlternative, ...strings] : strings;
  return { type: 'Group', alternatives };
}

function expandAlternative(astNode: AlternativeRegexToken): AlternativeRegexToken {
  // oxlint-disable-next-line no-use-before-define
  const elements = astNode.elements.map((n) => expandClassStringDisjunctions(n));
  return elements.some((n, index) => n !== astNode.elements[index]) ? { ...astNode, elements } : astNode;
}

function expandAlternatives(alternatives: AlternativeRegexToken[]): AlternativeRegexToken[] {
  let changed = false;
  const expanded: AlternativeRegexToken[] = [];
  for (const alternative of alternatives) {
    const expandedAlternative = expandAlternative(alternative);
    changed ||= expandedAlternative !== alternative;
    const isOnlyClass = alternative.elements.length === 1 && alternative.elements[0].type === 'CharacterClass';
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
 */
export function expandClassStringDisjunctions(astNode: RegexToken): RegexToken {
  switch (astNode.type) {
    case 'Character':
    case 'CharacterSet':
    case 'CharacterClassRange':
    case 'Backreference':
      return astNode;
    case 'Quantifier': {
      const element = expandClassStringDisjunctions(astNode.element);
      return element !== astNode.element ? { ...astNode, element } : astNode;
    }
    case 'Alternative':
      return expandAlternative(astNode);
    case 'CharacterClass':
      return expandClass(astNode);
    case 'ExpressionCharacterClass':
      return rejectMultiCharacterStrings(astNode);
    case 'ClassSubtraction':
    case 'ClassIntersection':
      return astNode;
    case 'Pattern':
    case 'Group':
    case 'CapturingGroup': {
      const alternatives = expandAlternatives(astNode.alternatives);
      return alternatives !== astNode.alternatives ? { ...astNode, alternatives } : astNode;
    }
    case 'Assertion': {
      if (astNode.kind === 'lookahead' || astNode.kind === 'lookbehind') {
        const alternatives = expandAlternatives(astNode.alternatives);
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
