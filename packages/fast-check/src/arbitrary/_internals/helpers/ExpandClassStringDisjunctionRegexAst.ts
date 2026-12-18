import { stringify } from '../../../utils/stringify.js';
import type { RegexToken } from './TokenizeRegex.js';

function raiseUnsupportedASTNode(astNode: never): Error {
  return new Error(`Unsupported AST node! Received: ${stringify(astNode)}`);
}

/**
 * Replace a class holding string literals \q{...} by its version without them.
 * One-character strings become members of the class, others become alternatives to it:
 * [a-e\q{xy|z}] becomes (?:[a-ez]|xy) and [\q{abc}] becomes (?:abc).
 */
function expandClass(astNode: Extract<RegexToken, { type: 'CharacterClass' }>): RegexToken {
  if (!astNode.expressions.some((n) => n.type === 'ClassStringDisjunction')) {
    return astNode;
  }
  const expressions: RegexToken[] = [];
  const strings: RegexToken[] = [];
  for (const expression of astNode.expressions) {
    if (expression.type !== 'ClassStringDisjunction') {
      expressions.push(expression);
      continue;
    }
    for (const string of expression.alternatives) {
      if (string.expressions.length === 1) {
        expressions.push(string.expressions[0]);
      } else {
        strings.push(string);
      }
    }
  }
  const branches: RegexToken[] =
    expressions.length !== 0 || strings.length === 0 ? [{ ...astNode, expressions }, ...strings] : strings;
  return branches.reduce((left, right) => ({ type: 'Disjunction', left, right }));
}

/**
 * Replace all the classes holding string literals \q{...} by their versions without them
 * @param astNode - The AST to be adapted
 */
export function expandClassStringDisjunctions(astNode: RegexToken): RegexToken {
  switch (astNode.type) {
    case 'Char':
    case 'Quantifier':
    case 'ClassRange':
    case 'Backreference':
    case 'UnicodeProperty':
      return astNode;
    case 'Repetition':
      return { ...astNode, expression: expandClassStringDisjunctions(astNode.expression) };
    case 'Alternative':
      return { ...astNode, expressions: astNode.expressions.map((n) => expandClassStringDisjunctions(n)) };
    case 'CharacterClass':
      return expandClass(astNode);
    case 'Group':
      return { ...astNode, expression: expandClassStringDisjunctions(astNode.expression) };
    case 'Disjunction':
      return {
        ...astNode,
        left: astNode.left !== null ? expandClassStringDisjunctions(astNode.left) : null,
        right: astNode.right !== null ? expandClassStringDisjunctions(astNode.right) : null,
      };
    case 'Assertion':
      if (astNode.kind === 'Lookahead' || astNode.kind === 'Lookbehind') {
        return { ...astNode, assertion: expandClassStringDisjunctions(astNode.assertion) };
      }
      return astNode;
    case 'ClassStringDisjunction':
      throw new Error(
        `Wrongly defined AST tree, ClassStringDisjunction nodes are only supposed to be found in classes!`,
      );
    default:
      throw raiseUnsupportedASTNode(astNode);
  }
}
