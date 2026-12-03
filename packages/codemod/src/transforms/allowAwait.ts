import type { ASTPath, Function, JSCodeshift } from 'jscodeshift';
import { isFunctionExpression, isNamedMember } from './ast.js';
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

function testCallee(j: JSCodeshift, path: ASTPath, node: unknown): { parameterized: boolean } | undefined {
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

// Plan first so a caller can validate every use of a shared property before changing callbacks.
export function awaitContext(
  j: JSCodeshift,
  path: ASTPath,
  filename: string,
): { functionToMakeAsync?: Function } | undefined {
  let child = path;
  for (let parent = path.parent; parent; child = parent, parent = parent.parent) {
    const node = parent.node;
    if (j.Function.check(node)) {
      if (child.node !== node.body) {
        return undefined;
      }
      if (node.async) {
        return {};
      }
      const test = parent.parent.node;
      const callee = j.CallExpression.check(test) ? testCallee(j, parent, test.callee) : undefined;
      if (
        !isFunctionExpression(j, node) ||
        !callee ||
        (!callee.parameterized && node.params.length) ||
        node.returnType ||
        node.generator ||
        !j.CallExpression.check(test) ||
        test.arguments[1] !== node
      ) {
        return undefined;
      }
      return { functionToMakeAsync: node };
    }
    if (j.ClassBody.check(node) || j.TSModuleBlock.check(node)) {
      return undefined;
    }
    if (j.Program.check(node)) {
      return /\.c[jt]s$/i.test(filename) ? undefined : {};
    }
  }
}

// Make a test callback async only when the runner will observe its returned promise.
export function allowAwait(j: JSCodeshift, path: ASTPath, filename: string): boolean {
  const context = awaitContext(j, path, filename);
  if (!context) {
    return false;
  }
  if (context.functionToMakeAsync) {
    context.functionToMakeAsync.async = true;
  }
  return true;
}
