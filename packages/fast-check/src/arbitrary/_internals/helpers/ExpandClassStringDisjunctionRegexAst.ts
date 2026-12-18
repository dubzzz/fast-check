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
      if (string.elements.length === 1) {
        expressions.push(string.elements[0]);
      } else {
        strings.push({ type: 'Alternative', expressions: string.elements });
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
    case 'Repetition': {
      const expression = expandClassStringDisjunctions(astNode.expression);
      return expression !== astNode.expression ? { ...astNode, expression } : astNode;
    }
    case 'Alternative': {
      const expressions = astNode.expressions.map((n) => expandClassStringDisjunctions(n));
      return expressions.some((n, index) => n !== astNode.expressions[index]) ? { ...astNode, expressions } : astNode;
    }
    case 'CharacterClass':
      return expandClass(astNode);
    case 'Group': {
      const expression = expandClassStringDisjunctions(astNode.expression);
      return expression !== astNode.expression ? { ...astNode, expression } : astNode;
    }
    case 'Disjunction': {
      const left = astNode.left !== null ? expandClassStringDisjunctions(astNode.left) : null;
      const right = astNode.right !== null ? expandClassStringDisjunctions(astNode.right) : null;
      return left !== astNode.left || right !== astNode.right ? { ...astNode, left, right } : astNode;
    }
    case 'Assertion': {
      if (astNode.kind === 'Lookahead' || astNode.kind === 'Lookbehind') {
        const assertion = expandClassStringDisjunctions(astNode.assertion);
        return assertion !== astNode.assertion ? { ...astNode, assertion } : astNode;
      }
      return astNode;
    }
    case 'ClassStringDisjunction':
      throw new Error(
        `Wrongly defined AST tree, ClassStringDisjunction nodes are only supposed to be found in classes!`,
      );
    default:
      throw raiseUnsupportedASTNode(astNode);
  }
}
