import { stringify } from '../../../utils/stringify.js';
import type * as RegexAst from './RegexAst.js';

function raiseUnsupportedASTNode(astNode: never): Error {
  return new Error(`Unsupported AST node! Received: ${stringify(astNode)}`);
}

type TraversalResults = { hasStart: boolean; hasEnd: boolean };

const dotStar: RegexAst.Quantifier = {
  type: 'Quantifier',
  min: 0,
  max: Number.POSITIVE_INFINITY,
  greedy: true,
  element: { type: 'CharacterSet', kind: 'any' },
};

function addMissingDotStarInAlternative(
  alternative: RegexAst.Alternative,
  isFirst: boolean,
  isLast: boolean,
): RegexAst.Alternative {
  const elements = alternative.elements;
  return {
    ...alternative,
    elements: elements.map((node, index) =>
      // oxlint-disable-next-line no-use-before-define
      addMissingDotStarTraversalAddMissing(node, isFirst && index === 0, isLast && index === elements.length - 1),
    ),
  };
}

function addMissingDotStarTraversalAddMissing(
  astNode: RegexAst.Element,
  isFirst: boolean,
  isLast: boolean,
): RegexAst.Element {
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
  const elements: RegexAst.Element[] = [];
  if (missingStart) {
    elements.push({ type: 'Assertion', kind: 'start' });
    elements.push(dotStar);
  }
  elements.push(revampedNode);
  if (missingEnd) {
    elements.push(dotStar);
    elements.push({ type: 'Assertion', kind: 'end' });
  }
  return { type: 'Group', modifiers: null, alternatives: [{ type: 'Alternative', elements }] };
}

function addMissingDotStarTraversalOfAlternatives(
  alternatives: RegexAst.Alternative[],
  isFirst: boolean,
  isLast: boolean,
  traversalResults: TraversalResults,
): RegexAst.Alternative[] {
  if (alternatives.length === 1 && alternatives[0].elements.length === 1) {
    // oxlint-disable-next-line no-use-before-define
    const element = addMissingDotStarTraversal(alternatives[0].elements[0], isFirst, isLast, traversalResults);
    return [{ ...alternatives[0], elements: [element] }];
  }
  traversalResults.hasStart = true; // disjunction and alternative always add missing start and end if any
  traversalResults.hasEnd = true;
  return alternatives.map((alternative) => addMissingDotStarInAlternative(alternative, isFirst, isLast));
}

function addMissingDotStarTraversal(
  astNode: RegexAst.Element,
  isFirst: boolean,
  isLast: boolean,
  traversalResults: TraversalResults,
): RegexAst.Element {
  switch (astNode.type) {
    case 'Character':
      return astNode;
    case 'CharacterSet':
      return astNode;
    case 'Quantifier':
      return astNode;
    case 'CharacterClass':
      return astNode;
    case 'ExpressionCharacterClass':
      return astNode;
    case 'Group':
    case 'CapturingGroup': {
      return {
        ...astNode,
        alternatives: addMissingDotStarTraversalOfAlternatives(astNode.alternatives, isFirst, isLast, traversalResults),
      };
    }
    case 'Assertion': {
      if (astNode.kind === 'start' || astNode.kind === 'lookahead') {
        traversalResults.hasStart = true;
      } else if (astNode.kind === 'end' || astNode.kind === 'lookbehind') {
        traversalResults.hasEnd = true;
      }
      return astNode;
    }
    case 'Backreference':
      return astNode;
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
export function addMissingDotStar(astNode: RegexAst.Pattern): RegexAst.Pattern {
  return {
    ...astNode,
    alternatives: astNode.alternatives.map((alternative) => addMissingDotStarInAlternative(alternative, true, true)),
  };
}
