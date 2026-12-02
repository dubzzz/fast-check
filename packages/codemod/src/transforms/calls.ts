import type { ASTPath, AwaitExpression, CallExpression, Collection, JSCodeshift } from 'jscodeshift';
import { isFunctionExpression } from './callbacks.js';
import { testCallee } from './testCalls.js';
import type { Report } from './transformFile.js';

// Visit children first because replacing a parent invalidates paths to its original children.
export function callsInsideOut(j: JSCodeshift, root: Collection): ASTPath<CallExpression>[] {
  return root.find(j.CallExpression).paths().reverse();
}

export function callResultPath(j: JSCodeshift, call: ASTPath<CallExpression>): ASTPath {
  return j.AwaitExpression.check(call.parent.node) ? call.parent : call;
}

// Applying the plan builds the await expression and makes the enclosing test callback async if needed.
export function planAwait(
  j: JSCodeshift,
  path: ASTPath<CallExpression>,
  filename: string,
  report: Report,
  unsupportedMessage: string,
): (() => AwaitExpression) | undefined {
  const call = path.node;
  const awaited = () => j.awaitExpression(call);

  let child: ASTPath = path;
  for (let parent = path.parent; parent; child = parent, parent = parent.parent) {
    const node = parent.node;
    if (j.Function.check(node)) {
      if (child.node !== node.body) {
        break;
      }
      if (node.async) {
        return awaited;
      }
      const test = parent.parent.node;
      if (
        !isFunctionExpression(j, node) ||
        node.returnType ||
        node.generator ||
        !j.CallExpression.check(test) ||
        test.arguments[1] !== node
      ) {
        break;
      }
      const callee = testCallee(j, parent, test.callee);
      if (!callee || (!callee.parameterized && node.params.length)) {
        break;
      }
      return () => {
        node.async = true;
        return awaited();
      };
    }
    if (j.ClassBody.check(node) || j.TSModuleBlock.check(node)) {
      break;
    }
    if (j.Program.check(node) && !/\.c[jt]s$/i.test(filename)) {
      return awaited;
    }
  }
  report(call, unsupportedMessage);
}
