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

// Ignore syntactic names such as obj.property and the key in { property: value }.
export function isReference(j: JSCodeshift, path: ASTPath<Identifier>): boolean {
  const parent = path.parent.node;
  if (
    j.ImportSpecifier.check(parent) ||
    j.ImportNamespaceSpecifier.check(parent) ||
    j.ImportDefaultSpecifier.check(parent)
  ) {
    return false;
  }
  if (j.ExportSpecifier.check(parent) && path.name === 'exported') {
    return false;
  }
  if (j.MemberExpression.check(parent) && path.name === 'property' && !parent.computed) {
    return false;
  }
  if (
    (j.Property.check(parent) || j.ObjectProperty.check(parent) || j.ObjectMethod.check(parent)) &&
    path.name === 'key' &&
    !parent.computed
  ) {
    return false;
  }
  return true;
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
