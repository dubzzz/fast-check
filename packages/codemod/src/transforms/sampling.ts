import type { ASTPath, CallExpression, JSCodeshift, ObjectExpression } from 'jscodeshift';
import { isNamedProperty } from './ast.js';
import { constantInputNamedFactory, isPropertyFactory } from './fastCheck.js';

export function isPropertyInput(j: JSCodeshift, path: ASTPath<CallExpression>): boolean | undefined {
  const input = path.get('arguments', 0);
  const factory = constantInputNamedFactory(j, input);
  if (factory !== undefined) {
    return isPropertyFactory(factory);
  }
  if (j.Identifier.check(input.node) && /^arb|arb$/i.test(input.node.name) && !/prop/i.test(input.node.name)) {
    return false;
  }
}

export function samplingOptions(
  j: JSCodeshift,
  params: CallExpression['arguments'][number] | undefined,
): { opts: ObjectExpression; keys: (string | undefined)[] } | undefined {
  if (params && !j.NumericLiteral.check(params) && !j.ObjectExpression.check(params)) {
    return;
  }
  const opts = j.ObjectExpression.check(params)
    ? params
    : j.objectExpression(params ? [j.objectProperty(j.identifier('numRuns'), params)] : []);
  const keys = opts.properties.map((p) => (isNamedProperty(j, p) ? p.key.name : undefined));
  if (keys.includes(undefined) || new Set(keys).size !== keys.length || keys.includes('noPredicateExecution')) {
    return;
  }
  return { opts, keys };
}
