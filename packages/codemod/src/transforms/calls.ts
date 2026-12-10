import type { ASTPath, AwaitExpression, CallExpression, Collection, JSCodeshift } from 'jscodeshift';
import { runnerAwaitsCallback } from './testCalls.js';
import type { Report } from './transformFile.js';

// Visit children first because replacing a parent invalidates paths to its original children.
export function callsInsideOut(j: JSCodeshift, root: Collection): ASTPath<CallExpression>[] {
  return root.find(j.CallExpression).paths().reverse();
}

export function callResultPath(j: JSCodeshift, call: ASTPath<CallExpression>): ASTPath {
  return j.AwaitExpression.check(call.parent.node) ? call.parent : call;
}

// Where the call can be awaited does not depend on the enclosing function being a test: an async function or the top
// level of an ES module can await, a synchronous function, a class body, a namespace or a CommonJS top level cannot.
// The one exception is a synchronous test callback, such as the one of `it` or `test`, which can be made async because
// the test runner awaits it.
// Applying the plan builds the await expression and makes that test callback async if needed.
export function planAwait(
  j: JSCodeshift,
  path: ASTPath<CallExpression>,
  filename: string,
  report: Report,
  unsupportedMessage: string,
): (() => AwaitExpression) | undefined {
  const call = path.node;
  const awaited = () => j.awaitExpression(call);

  // The closest function, class body, namespace or program around the call decides, `child` being its part that holds
  // the call.
  let child: ASTPath = path;
  while (![j.Function, j.ClassBody, j.TSModuleBlock, j.Program].some((type) => type.check(child.parent.node))) {
    child = child.parent;
  }
  const parent = child.parent;
  const node = parent.node;
  const inBody = j.Function.check(node) && child.node === node.body;
  if ((inBody && node.async) || (j.Program.check(node) && !/\.c[jt]s$/i.test(filename))) {
    return awaited;
  }
  if (inBody && !node.returnType && !node.generator && runnerAwaitsCallback(j, parent)) {
    return () => {
      node.async = true;
      return awaited();
    };
  }
  report(call, unsupportedMessage);
}
