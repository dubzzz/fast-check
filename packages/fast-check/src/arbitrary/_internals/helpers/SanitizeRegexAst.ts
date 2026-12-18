import { stringify } from '../../../utils/stringify.js';
import type { RegexToken } from './TokenizeRegex.js';

function raiseUnsupportedASTNode(astNode: never): Error {
  return new Error(`Unsupported AST node! Received: ${stringify(astNode)}`);
}

type TraversalResults = { hasStart: boolean; hasEnd: boolean };
type AlternativeRegexToken = Extract<RegexToken, { type: 'Alternative' }>;

function dotStar(): RegexToken {
  const dot: RegexToken = { type: 'CharacterSet', kind: 'any' };
  return { type: 'Quantifier', min: 0, max: Number.POSITIVE_INFINITY, greedy: true, element: dot };
}

function withDotStar(elements: RegexToken[], missingStart: boolean, missingEnd: boolean): AlternativeRegexToken {
  const wrapped: RegexToken[] = [];
  if (missingStart) {
    wrapped.push({ type: 'Assertion', kind: 'start' }, dotStar());
  }
  wrapped.push(...elements);
  if (missingEnd) {
    wrapped.push(dotStar(), { type: 'Assertion', kind: 'end' });
  }
  return { type: 'Alternative', elements: wrapped };
}

function addMissingDotStarTraversalAddMissing(astNode: RegexToken, isFirst: boolean, isLast: boolean): RegexToken {
  if (!isFirst && !isLast) {
    return astNode;
  }
  const traversalResults = { hasStart: false, hasEnd: false };
  // oxlint-disable-next-line no-use-before-define
  const revampedNode = addMissingDotStarTraversal(astNode, isFirst, isLast, traversalResults);
  const missingStart = isFirst && !traversalResults.hasStart;
  const missingEnd = isLast && !traversalResults.hasEnd;
  if (!missingStart && !missingEnd) {
    return revampedNode;
  }
  return { type: 'Group', alternatives: [withDotStar([revampedNode], missingStart, missingEnd)] };
}

function addMissingDotStarToElements(alternative: AlternativeRegexToken, isFirst: boolean, isLast: boolean) {
  const elements = alternative.elements.map((node, index) =>
    addMissingDotStarTraversalAddMissing(
      node,
      isFirst && index === 0,
      isLast && index === alternative.elements.length - 1,
    ),
  );
  return { ...alternative, elements };
}

function addMissingDotStarTraversalAlternatives(
  alternatives: AlternativeRegexToken[],
  isFirst: boolean,
  isLast: boolean,
  traversalResults: TraversalResults,
): AlternativeRegexToken[] {
  if (alternatives.length === 1) {
    const alternative = alternatives[0];
    if (alternative.elements.length === 0) {
      return alternatives; // nothing to traverse
    }
    if (alternative.elements.length === 1) {
      // A single element is traversed as is: it may define the start or the end
      // oxlint-disable-next-line no-use-before-define
      const element = addMissingDotStarTraversal(alternative.elements[0], isFirst, isLast, traversalResults);
      return [{ ...alternative, elements: [element] }];
    }
  }
  // Several elements or several alternatives always add their own missing start and end if any
  traversalResults.hasStart = true;
  traversalResults.hasEnd = true;
  return alternatives.map((alternative) => addMissingDotStarToElements(alternative, isFirst, isLast));
}

function addMissingDotStarTraversal(
  astNode: RegexToken,
  isFirst: boolean,
  isLast: boolean,
  traversalResults: TraversalResults,
): RegexToken {
  switch (astNode.type) {
    case 'Character':
    case 'CharacterSet':
      return astNode;
    case 'Quantifier':
      return astNode;
    case 'Alternative':
      return addMissingDotStarTraversalAlternatives([astNode], isFirst, isLast, traversalResults)[0];
    case 'CharacterClass':
    case 'ExpressionCharacterClass':
    case 'ClassSubtraction':
    case 'ClassIntersection':
      return astNode;
    case 'CharacterClassRange':
      return astNode;
    case 'Pattern':
    case 'Group':
    case 'CapturingGroup': {
      const alternatives = addMissingDotStarTraversalAlternatives(
        astNode.alternatives,
        isFirst,
        isLast,
        traversalResults,
      );
      return { ...astNode, alternatives };
    }
    case 'Assertion': {
      if (astNode.kind === 'start' || astNode.kind === 'lookahead') {
        traversalResults.hasStart = true;
        return astNode;
      } else if (astNode.kind === 'end' || astNode.kind === 'lookbehind') {
        traversalResults.hasEnd = true;
        return astNode;
      } else if (astNode.kind === 'word') {
        return astNode;
      } else {
        throw new Error(`Assertions of kind ${astNode.kind} not implemented yet!`);
      }
    }
    case 'Backreference':
      return astNode;
    case 'ClassStringDisjunction':
      throw new Error(`Wrongly defined AST tree, ClassStringDisjunction nodes not supposed to be scanned!`);
    default:
      throw raiseUnsupportedASTNode(astNode);
  }
}

/**
 * Revamp a regex token tree into one featuring missing ^ and $ assertions.
 *
 * WARNING: The produced tree may not define the same groups.
 * Refer to the unit tests for more details on this limitation.
 */
export function addMissingDotStar(astNode: RegexToken): RegexToken {
  if (astNode.type !== 'Pattern') {
    return addMissingDotStarTraversalAddMissing(astNode, true, true);
  }
  // The pattern stays the root: what it misses is added within it
  const traversalResults = { hasStart: false, hasEnd: false };
  const alternatives = addMissingDotStarTraversalAlternatives(astNode.alternatives, true, true, traversalResults);
  if (traversalResults.hasStart && traversalResults.hasEnd) {
    return { ...astNode, alternatives };
  }
  // Only reachable with a single alternative made of at most one element: no need for a group
  const alternative = withDotStar(alternatives[0].elements, !traversalResults.hasStart, !traversalResults.hasEnd);
  return { ...astNode, alternatives: [alternative] };
}

function removeEmptyRepetitionsInAlternative(
  astNode: AlternativeRegexToken,
  multiline: boolean,
): { astNode: AlternativeRegexToken; onlyEmpty: boolean } {
  // oxlint-disable-next-line no-use-before-define
  const removeds = astNode.elements.map((element) => removeEmptyRepetitionsInternal(element, multiline));
  const elements = removeds.map((removed) => removed.astNode);
  const changed = elements.some((element, index) => element !== astNode.elements[index]);
  return {
    astNode: changed ? { ...astNode, elements } : astNode,
    onlyEmpty: removeds.every((removed) => removed.onlyEmpty),
  };
}

function removeEmptyRepetitionsInternal(
  astNode: RegexToken,
  multiline: boolean,
): { astNode: RegexToken; onlyEmpty: boolean } {
  switch (astNode.type) {
    case 'Quantifier': {
      const element = removeEmptyRepetitionsInternal(astNode.element, multiline);
      if (astNode.min <= astNode.max && (astNode.max === 0 || element.onlyEmpty)) {
        return { astNode: { type: 'Group', alternatives: [{ type: 'Alternative', elements: [] }] }, onlyEmpty: true };
      }
      return {
        astNode: element.astNode !== astNode.element ? { ...astNode, element: element.astNode } : astNode,
        onlyEmpty: false,
      };
    }
    case 'Alternative':
      return removeEmptyRepetitionsInAlternative(astNode, multiline);
    case 'Pattern':
    case 'Group':
    case 'CapturingGroup': {
      const removeds = astNode.alternatives.map((alternative) =>
        removeEmptyRepetitionsInAlternative(alternative, multiline),
      );
      const alternatives = removeds.map((removed) => removed.astNode);
      const changed = alternatives.some((alternative, index) => alternative !== astNode.alternatives[index]);
      return {
        astNode: changed ? { ...astNode, alternatives } : astNode,
        onlyEmpty: removeds.every((removed) => removed.onlyEmpty),
      };
    }
    case 'Assertion':
      return { astNode, onlyEmpty: !multiline && (astNode.kind === 'start' || astNode.kind === 'end') };
    default:
      return { astNode, onlyEmpty: false };
  }
}

export function removeEmptyRepetitions(astNode: RegexToken, multiline: boolean): RegexToken {
  return removeEmptyRepetitionsInternal(astNode, multiline).astNode;
}
