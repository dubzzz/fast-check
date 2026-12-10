import type { CallExpression, JSCodeshift, ObjectExpression, ObjectMethod, ObjectProperty } from 'jscodeshift';
import { isNamedProperty, isFunctionExpression, isExpression } from './ast.js';
import type { Expression } from './ast.js';

// Inspect property nodes without normalizing syntax: sampling and stringUnit edit those nodes in place.
// Keep duplicates for callers to diagnose and leave string keys, methods, getters and spreads for review.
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

function methodAsFunction(j: JSCodeshift, method: ObjectMethod) {
  const { params, body, generator, async, returnType, typeParameters } = method;
  return Object.assign(j.functionExpression(null, params, body, generator), { async, returnType, typeParameters });
}

// Plugin migration consumes values and can rebuild methods as callbacks and normalize string keys.
// It requires unique keys so a removed option cannot expose an earlier overwritten value.
export function readOptions(
  j: JSCodeshift,
  properties: ObjectExpression['properties'],
): Map<string, Expression> | undefined {
  const options = new Map<string, Expression>();
  for (const prop of properties) {
    if ((prop.type !== 'ObjectProperty' && prop.type !== 'ObjectMethod') || prop.computed) {
      return undefined;
    }
    const key = prop.key.type === 'Identifier' ? prop.key.name : 'value' in prop.key ? prop.key.value : undefined;
    // Getters and setters have no value to read.
    const value =
      prop.type === 'ObjectProperty' ? prop.value : prop.kind === 'method' ? methodAsFunction(j, prop) : undefined;
    if (typeof key !== 'string' || options.has(key) || !isExpression(j, value)) {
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
