import type { ASTPath, JSCodeshift } from 'jscodeshift';
import { isNamedMember } from './ast.js';
import { findBindings } from './bindings.js';
import { importOfBinding } from './imports.js';

const testNames = ['it', 'test'];

function isTestApi(j: JSCodeshift, path: ASTPath, node: unknown): boolean {
  if (!j.Identifier.check(node)) {
    return false;
  }
  const bindings = findBindings(j, path, node.name);
  if (!bindings) {
    return testNames.includes(node.name);
  }
  const binding = bindings.length === 1 ? importOfBinding(j, bindings[0]) : undefined;
  return (
    binding?.namedExport !== undefined &&
    !binding.typeOnly &&
    testNames.includes(binding.namedExport) &&
    ['vitest', '@jest/globals', 'node:test'].includes(binding.source)
  );
}

export function testCallee(j: JSCodeshift, path: ASTPath, node: unknown): { parameterized: boolean } | undefined {
  if (isTestApi(j, path, node)) {
    return { parameterized: false };
  }
  if (j.MemberExpression.check(node) && !node.computed) {
    return testCallee(j, path, node.object);
  }
  const callee = j.CallExpression.check(node)
    ? node.callee
    : j.TaggedTemplateExpression.check(node)
      ? node.tag
      : undefined;
  if (isNamedMember(j, callee) && ['each', 'skipIf', 'runIf'].includes(callee.property.name)) {
    const test = testCallee(j, path, callee.object);
    if (test) {
      return { parameterized: test.parameterized || callee.property.name === 'each' };
    }
  }
}
