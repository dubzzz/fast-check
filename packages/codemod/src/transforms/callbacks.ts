import type {
  ASTNode,
  ASTPath,
  ArrowFunctionExpression,
  BlockStatement,
  FunctionDeclaration,
  FunctionExpression,
  JSCodeshift,
} from 'jscodeshift';
import { findFunctionOrConstDeclaration } from './bindings.js';

type Callback = ArrowFunctionExpression | FunctionExpression | FunctionDeclaration;

export function isFunctionExpression(
  j: JSCodeshift,
  node: unknown,
): node is ArrowFunctionExpression | FunctionExpression {
  return j.ArrowFunctionExpression.check(node) || j.FunctionExpression.check(node);
}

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

export function usesReceiver(j: JSCodeshift, node: ASTNode): boolean {
  const root = j(node);
  return root.find(j.ThisExpression).size() > 0 || root.find(j.Super).size() > 0;
}

export function callbackStatements(j: JSCodeshift, body: Callback['body']): BlockStatement['body'] {
  return j.BlockStatement.check(body) ? body.body : [j.returnStatement(body)];
}
