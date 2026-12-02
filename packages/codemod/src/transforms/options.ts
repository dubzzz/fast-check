import type { CallExpression, JSCodeshift, ObjectExpression, ObjectProperty } from 'jscodeshift';
import { isNamedProperty } from './ast.js';
import type { Expression } from './ast.js';
import { isFunctionExpression } from './callbacks.js';

export function inspectOptions(
  j: JSCodeshift,
  object: ObjectExpression,
): {
  named: Map<string, ObjectProperty[]>;
  hasUnsupportedProperties: boolean;
} {
  const known = object.properties.filter((entry) => isNamedProperty(j, entry));
  const named = Map.groupBy(known, (entry) => entry.key.name);
  return { named, hasUnsupportedProperties: known.length !== object.properties.length };
}

export function setOptionsArgument(call: CallExpression, index: number, options: ObjectExpression): boolean {
  if (!options.properties.length) {
    return call.arguments.splice(index, 1).length !== 0;
  }
  if (call.arguments[index] === options) {
    return false;
  }
  call.arguments[index] = options;
  return true;
}

function isExpression(j: JSCodeshift, node: unknown): node is Expression {
  return j.Expression.check(node);
}

export function readOptions(
  j: JSCodeshift,
  properties: ObjectExpression['properties'],
): Map<string, Expression> | undefined {
  const options = new Map<string, Expression>();
  for (const prop of properties) {
    let value: Expression;
    if (prop.type === 'ObjectMethod' && prop.kind === 'method' && !prop.computed) {
      const fn = j.functionExpression(null, prop.params, prop.body, prop.generator);
      fn.async = prop.async;
      fn.returnType = prop.returnType;
      fn.typeParameters = prop.typeParameters;
      value = fn;
    } else if (
      (prop.type === 'ObjectProperty' || prop.type === 'Property') &&
      !prop.computed &&
      (!('kind' in prop) || prop.kind === 'init') &&
      isExpression(j, prop.value)
    ) {
      value = prop.value;
    } else {
      return undefined;
    }
    const key = prop.key.type === 'Identifier' ? prop.key.name : 'value' in prop.key ? prop.key.value : undefined;
    if (typeof key !== 'string' || options.has(key)) {
      return undefined;
    }
    options.set(key, value);
  }
  return options;
}

export function isSimpleOption(j: JSCodeshift, value: Expression): boolean {
  return (
    j.Literal.check(value) ||
    j.Identifier.check(value) ||
    isFunctionExpression(j, value) ||
    (j.ArrayExpression.check(value) && value.elements.every((item) => isExpression(j, item) && isSimpleOption(j, item)))
  );
}
