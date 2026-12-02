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
import { isFunctionExpression } from './ast.js';
import { findFunctionOrConstDeclaration, findBindings, isVariable } from './bindings.js';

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

// A nested ordinary function has its own receiver/arguments; arrows inherit the
// surrounding callback's context. Property names are not references to arguments.
function belongsToContext(j: JSCodeshift, path: ASTPath<Node>, root: ASTNode): boolean {
  for (let parent = path.parent; parent && parent.node !== root; parent = parent.parent) {
    if (j.Function.check(parent.node) && !j.ArrowFunctionExpression.check(parent.node)) return false;
  }
  return true;
}

export function usesReceiver(j: JSCodeshift, node: ASTNode): boolean {
  return j(node)
    .find(j.Node)
    .some((path) => (j.ThisExpression.check(path.node) || j.Super.check(path.node)) && belongsToContext(j, path, node));
}

export function usesFunctionContext(j: JSCodeshift, node: ASTNode): boolean {
  if (usesReceiver(j, node)) return true;
  return j(node)
    .find(j.Identifier, { name: 'arguments' })
    .some((path) => isVariable(j, path) && belongsToContext(j, path, node) && !findBindings(j, path, 'arguments'));
}

export function callbackStatements(j: JSCodeshift, body: Callback['body']): BlockStatement['body'] {
  return j.BlockStatement.check(body) ? body.body : [j.returnStatement(body)];
}
