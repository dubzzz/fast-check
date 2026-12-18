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

function wrapWithDotStar(elements: RegexToken[], missingStart: boolean, missingEnd: boolean): RegexToken {
  const wrapped: RegexToken[] = [];
  if (missingStart) {
    wrapped.push({ type: 'Assertion', kind: 'start' }, dotStar());
  }
  wrapped.push(...elements);
  if (missingEnd) {
    wrapped.push(dotStar(), { type: 'Assertion', kind: 'end' });
  }
  return { type: 'Group', alternatives: [{ type: 'Alternative', elements: wrapped }] };
}

function addMissingDotStarTraversalAddMissing(
  astNode: RegexToken,
  isFirst: boolean,
  isLast: boolean,
  multiline: boolean,
): RegexToken {
  if (!isFirst && !isLast) {
    return astNode;
  }
  const traversalResults = { hasStart: false, hasEnd: false };
  // oxlint-disable-next-line no-use-before-define
  const revampedNode = addMissingDotStarTraversal(astNode, isFirst, isLast, traversalResults, multiline);
  const missingStart = isFirst && !traversalResults.hasStart;
  const missingEnd = isLast && !traversalResults.hasEnd;
  if (!missingStart && !missingEnd) {
    return revampedNode;
  }
  return wrapWithDotStar([revampedNode], missingStart, missingEnd);
}

function canBeEmpty(astNode: RegexToken): boolean {
  switch (astNode.type) {
    case 'Quantifier':
      return astNode.min === 0 || canBeEmpty(astNode.element);
    case 'Group':
    case 'CapturingGroup':
      return astNode.alternatives.some((alternative) => alternative.elements.every(canBeEmpty));
    case 'Assertion':
      return true;
    default:
      return false;
  }
}

function canOnlyBeEmpty(astNode: RegexToken): boolean {
  switch (astNode.type) {
    case 'Quantifier':
      return astNode.max === 0 || canOnlyBeEmpty(astNode.element);
    case 'Group':
    case 'CapturingGroup':
      return astNode.alternatives.every((alternative) => alternative.elements.every(canOnlyBeEmpty));
    default:
      return false;
  }
}

function holdsLiveAssertion(astNode: RegexToken, ignoredKind?: 'start' | 'end'): boolean {
  switch (astNode.type) {
    case 'Assertion':
      return astNode.kind !== ignoredKind;
    case 'Quantifier':
      return astNode.max !== 0 && holdsLiveAssertion(astNode.element, ignoredKind);
    case 'Group':
    case 'CapturingGroup':
      return astNode.alternatives.some((alternative) =>
        alternative.elements.some((element) => holdsLiveAssertion(element, ignoredKind)),
      );
    default:
      return false;
  }
}

function emptyGroup(): RegexToken {
  return { type: 'Group', alternatives: [{ type: 'Alternative', elements: [] }] };
}

function emptyPart(astNode: RegexToken): RegexToken | undefined {
  switch (astNode.type) {
    case 'Assertion':
    case 'Backreference':
      return astNode;
    case 'Quantifier':
      return astNode.min === 0 ? emptyGroup() : emptyPart(astNode.element);
    case 'Group':
    case 'CapturingGroup': {
      const alternatives: AlternativeRegexToken[] = [];
      for (const alternative of astNode.alternatives) {
        const elements = alternative.elements.map(emptyPart);
        if (elements.every((element): element is RegexToken => element !== undefined)) {
          alternatives.push({ ...alternative, elements });
        }
      }
      return alternatives.length !== 0 ? { ...astNode, alternatives } : undefined;
    }
    default:
      return undefined;
  }
}

function findBoundaryIndex(elements: RegexToken[], indices: number[], kind: 'start' | 'end'): number {
  // Elements able to match '' do not hide the ^ (or $) next to them
  let anchorIndex = -1;
  for (const index of indices) {
    const element = elements[index];
    if (element.type === 'Assertion' && element.kind === kind) {
      anchorIndex = index;
    } else if (!canBeEmpty(element)) {
      break;
    }
  }
  if (anchorIndex !== -1) {
    return anchorIndex;
  }
  const boundaryIndex = indices.find((index) => !canOnlyBeEmpty(elements[index]));
  return boundaryIndex !== undefined ? boundaryIndex : indices[0];
}

function addMissingDotStarToElements(
  alternative: AlternativeRegexToken,
  isFirst: boolean,
  isLast: boolean,
  multiline: boolean,
) {
  if (alternative.elements.length === 0) {
    return alternative;
  }
  const indices = alternative.elements.map((_, index) => index);
  const firstIndex = isFirst ? findBoundaryIndex(alternative.elements, indices, 'start') : -1;
  const lastIndex = isLast
    ? findBoundaryIndex(alternative.elements, [...indices].reverse(), 'end')
    : alternative.elements.length;
  const elements = alternative.elements.map((node, index) => {
    if (index < firstIndex || index > lastIndex) {
      // Without multiline, only '' can be found before ^ or after $
      // Elements holding other assertions than the boundary's are kept as is, as stringMatching handled them before
      if (multiline || holdsLiveAssertion(node, index < firstIndex ? 'start' : 'end')) {
        return node;
      }
      return holdsLiveAssertion(node) ? (emptyPart(node) ?? node) : emptyGroup();
    }
    return addMissingDotStarTraversalAddMissing(node, index === firstIndex, index === lastIndex, multiline);
  });
  return { ...alternative, elements };
}

function addMissingDotStarTraversalAlternatives(
  alternatives: AlternativeRegexToken[],
  isFirst: boolean,
  isLast: boolean,
  traversalResults: TraversalResults,
  multiline: boolean,
): AlternativeRegexToken[] {
  if (alternatives.length === 1) {
    const alternative = alternatives[0];
    if (alternative.elements.length === 0) {
      return alternatives; // nothing to traverse
    }
    if (alternative.elements.length === 1) {
      // A single element is traversed as is: it may define the start or the end
      // oxlint-disable-next-line no-use-before-define
      const element = addMissingDotStarTraversal(alternative.elements[0], isFirst, isLast, traversalResults, multiline);
      return [{ ...alternative, elements: [element] }];
    }
  }
  // Several elements or several alternatives always add their own missing start and end if any
  traversalResults.hasStart = true;
  traversalResults.hasEnd = true;
  return alternatives.map((alternative) => addMissingDotStarToElements(alternative, isFirst, isLast, multiline));
}

function addMissingDotStarTraversal(
  astNode: RegexToken,
  isFirst: boolean,
  isLast: boolean,
  traversalResults: TraversalResults,
  multiline: boolean,
): RegexToken {
  switch (astNode.type) {
    case 'Character':
    case 'CharacterSet':
      return astNode;
    case 'Quantifier':
      return astNode;
    case 'Alternative':
      return addMissingDotStarTraversalAlternatives([astNode], isFirst, isLast, traversalResults, multiline)[0];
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
        multiline,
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
export function addMissingDotStar(astNode: RegexToken, multiline = false): RegexToken {
  if (astNode.type !== 'Pattern') {
    return addMissingDotStarTraversalAddMissing(astNode, true, true, multiline);
  }
  // The pattern stays the root: what it misses is added within it
  const traversalResults = { hasStart: false, hasEnd: false };
  const alternatives = addMissingDotStarTraversalAlternatives(
    astNode.alternatives,
    true,
    true,
    traversalResults,
    multiline,
  );
  if (traversalResults.hasStart && traversalResults.hasEnd) {
    return { ...astNode, alternatives };
  }
  // Only reachable with a single alternative made of at most one element
  const wrapped = wrapWithDotStar(alternatives[0].elements, !traversalResults.hasStart, !traversalResults.hasEnd);
  return { ...astNode, alternatives: [{ type: 'Alternative', elements: [wrapped] }] };
}
