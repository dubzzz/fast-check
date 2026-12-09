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

// The key and the decorators of a method run in the code around the method, with its scope and its receiver, though
// ast-types files them under the scope of the method.
export function isEvaluatedOutsideFunction(j: JSCodeshift, path: ASTPath<unknown>): boolean {
  return (path.name === 'key' || path.name === 'decorators') && j.Function.check(path.parentPath?.value);
}

// The parameters of a function, with their default values, do not see what the body of the function declares, though
// ast-types files both under the scope of the function.
export function isParameterList(j: JSCodeshift, path: ASTPath<unknown>): boolean {
  return path.name === 'params' && j.Function.check(path.parentPath?.value);
}

export function isVariable(j: JSCodeshift, path: ASTPath<Identifier>): boolean {
  const parent = path.parent.node;
  if (j.ModuleSpecifier.check(parent)) {
    // The local name of an import or of an export, unless the export comes from another module
    return path.name === 'local' && !(j.ExportSpecifier.check(parent) && path.parent.parent.node.source);
  }
  // Neither the name of a property, as in `{ name: 1 }` or `a.name`, nor the right side of `A.B` in a type, nor a label
  return !(
    ((path.name === 'key' || path.name === 'property') && !parent.computed) ||
    (j.TSQualifiedName.check(parent) && path.name === 'right') ||
    path.name === 'label'
  );
}
