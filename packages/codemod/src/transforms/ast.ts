import type {
  ASTPath,
  ArrowFunctionExpression,
  FunctionExpression,
  CallExpression,
  Identifier,
  JSCodeshift,
  MemberExpression,
  ObjectProperty,
  SpreadElement,
  VariableDeclarator,
} from 'jscodeshift';

export type Expression = Exclude<CallExpression['arguments'][number], SpreadElement>;

export function isExpression(j: JSCodeshift, node: unknown): node is Expression {
  return j.Expression.check(node);
}

export function isNamedMember(j: JSCodeshift, node: unknown): node is MemberExpression & { property: Identifier } {
  return j.MemberExpression.check(node) && !node.computed && j.Identifier.check(node.property);
}

export function isNamedProperty(j: JSCodeshift, node: unknown): node is ObjectProperty & { key: Identifier } {
  return j.ObjectProperty.check(node) && !node.computed && j.Identifier.check(node.key);
}

export function isStatementInList(j: JSCodeshift, path: ASTPath): boolean {
  return j.Program.check(path.parent.node) || j.BlockStatement.check(path.parent.node);
}

// A const declarator whose left side is a plain identifier, as in `const name = value`, so that `value` is the
// value of `name`. Destructuring, as in `const { name } = value`, is rejected. Constraints on the statement
// (single declarator, export status, comments) belong to the caller.
export function isConstIdentifierDeclarator(
  j: JSCodeshift,
  path: ASTPath | undefined,
): path is ASTPath<VariableDeclarator & { id: Identifier }> {
  return (
    j.VariableDeclarator.check(path?.node) &&
    j.Identifier.check(path.node.id) &&
    j.VariableDeclaration.check(path.parent.node) &&
    path.parent.node.kind === 'const'
  );
}

export function isFunctionExpression(
  j: JSCodeshift,
  node: unknown,
): node is ArrowFunctionExpression | FunctionExpression {
  return j.ArrowFunctionExpression.check(node) || j.FunctionExpression.check(node);
}

// A parameter that is a plain identifier, as in `function f(name)`, so that `name` holds the argument as passed.
// Destructured parameters and parameters with a default value are rejected.
export function isIdentifierParameter(j: JSCodeshift, path: ASTPath<Identifier>): boolean {
  return path.parentPath?.name === 'params' && j.Function.check(path.parent.node);
}

// The part of the head of a function that `path` is, for the parts that ast-types files under the function's own scope.
// The key and the decorators of a method run 'outside' the method, with the scope and the receiver of the code around
// it. The 'parameters' do not see what the body of the function declares.
export function functionHeadPart(j: JSCodeshift, path: ASTPath<unknown>): 'outside' | 'parameters' | undefined {
  if (!j.Function.check(path.parentPath?.value)) {
    return undefined;
  }
  if (path.name === 'key' || path.name === 'decorators') {
    return 'outside';
  }
  return path.name === 'params' ? 'parameters' : undefined;
}

export function isVariable(j: JSCodeshift, path: ASTPath<Identifier>): boolean {
  const parent = path.parent.node;
  if (
    j.ImportSpecifier.check(parent) ||
    j.ImportDefaultSpecifier.check(parent) ||
    j.ImportNamespaceSpecifier.check(parent)
  ) {
    return path.name === 'local';
  }
  if (j.ExportSpecifier.check(parent)) {
    return path.name === 'local' && !path.parent.parent.node.source;
  }
  if ((path.name === 'key' || path.name === 'property') && !parent.computed) {
    return false;
  }
  if (j.TSQualifiedName.check(parent) && path.name === 'right') {
    return false;
  }
  if (path.name === 'label') {
    return false;
  }
  return true;
}
