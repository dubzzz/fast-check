import type {
  ASTPath,
  ArrowFunctionExpression,
  FunctionExpression,
  CallExpression,
  Identifier,
  JSCodeshift,
  MemberExpression,
  Node,
  ObjectProperty,
  SpreadElement,
} from 'jscodeshift';

export type Expression = Exclude<CallExpression['arguments'][number], SpreadElement>;

export function isNamedMember(j: JSCodeshift, node: unknown): node is MemberExpression & { property: Identifier } {
  return j.MemberExpression.check(node) && !node.computed && j.Identifier.check(node.property);
}

export function isNamedProperty(j: JSCodeshift, node: unknown): node is ObjectProperty & { key: Identifier } {
  return j.ObjectProperty.check(node) && !node.computed && j.Identifier.check(node.key);
}

export function withComments<T extends Node>(replacement: T, original: Node): T {
  replacement.comments = original.comments;
  return replacement;
}

export function isStatementInList(j: JSCodeshift, path: ASTPath): boolean {
  return j.Program.check(path.parent.node) || j.BlockStatement.check(path.parent.node);
}

export function isFunctionExpression(
  j: JSCodeshift,
  node: unknown,
): node is ArrowFunctionExpression | FunctionExpression {
  return j.ArrowFunctionExpression.check(node) || j.FunctionExpression.check(node);
}
