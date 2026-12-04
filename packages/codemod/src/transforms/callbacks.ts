import type {
  ASTNode,
  ASTPath,
  ArrowFunctionExpression,
  BlockStatement,
  FunctionDeclaration,
  FunctionExpression,
  JSCodeshift,
  Node,
} from 'jscodeshift';
import { functionHeadPart, isFunctionExpression } from './ast.js';
import { findFunctionOrConstDeclaration } from './bindings.js';

type Callback = ArrowFunctionExpression | FunctionExpression | FunctionDeclaration;

export function resolveCallback(j: JSCodeshift, path: ASTPath, expression: unknown): Callback | undefined {
  if (isFunctionExpression(j, expression)) {
    return expression;
  }
  if (!j.Identifier.check(expression)) {
    return undefined;
  }
  const declaration = findFunctionOrConstDeclaration(j, path, expression);
  if (j.FunctionDeclaration.check(declaration)) {
    return declaration;
  }
  if (isFunctionExpression(j, declaration?.init)) {
    return declaration.init;
  }
}

// Whether `path` sees the receiver and the arguments of the function `root`. A nested ordinary function has its own,
// while an arrow function, and the key and the decorators of a method, see those of the function around it.
export function sharesFunctionContext(j: JSCodeshift, path: ASTPath<Node>, root: ASTNode): boolean {
  for (let child = path; child.parentPath && child.parentPath.value !== root; child = child.parentPath) {
    const parent = child.parentPath.value;
    if (
      j.Function.check(parent) &&
      !j.ArrowFunctionExpression.check(parent) &&
      functionHeadPart(j, child) !== 'outside'
    ) {
      return false;
    }
  }
  return true;
}

export function usesReceiver(j: JSCodeshift, node: ASTNode): boolean {
  return j(node)
    .find(j.Node)
    .some(
      (path) => (j.ThisExpression.check(path.node) || j.Super.check(path.node)) && sharesFunctionContext(j, path, node),
    );
}

export function callbackStatements(j: JSCodeshift, body: Callback['body']): BlockStatement['body'] {
  return j.BlockStatement.check(body) ? body.body : [j.returnStatement(body)];
}
