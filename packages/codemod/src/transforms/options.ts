import type { CallExpression, JSCodeshift, ObjectExpression, ObjectProperty } from 'jscodeshift';
import { isNamedProperty } from './ast.js';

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
