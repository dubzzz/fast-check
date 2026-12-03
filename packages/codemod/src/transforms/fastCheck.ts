import type { ASTPath, Identifier, JSCodeshift, MemberExpression } from 'jscodeshift';
import { isNamedMember, isConstIdentifierDeclarator } from './ast.js';
import { findBinding, findBindings } from './bindings.js';
import { resolveImport } from './imports.js';

// The lookups below resolve named references only: an identifier, as `check`, or a member written with a dot, as
// `fc.check`. Computed access, as `fc['check']`, reaches the same export at runtime but is not resolved: the
// transforms read and rewrite these references as identifiers.

export function isFastCheckNamespace(j: JSCodeshift, path: ASTPath, node: unknown): node is Identifier {
  const binding = resolveImport(j, path, node);
  return binding?.source === 'fast-check' && !binding.typeOnly && binding.namedExport === undefined;
}

// A member of a fast-check namespace written with a dot, as `fc.property`.
export function isNamedFastCheckMember(
  j: JSCodeshift,
  path: ASTPath,
  node: unknown,
  name?: string,
): node is MemberExpression & { object: Identifier; property: Identifier } {
  return (
    isNamedMember(j, node) &&
    (name === undefined || node.property.name === name) &&
    isFastCheckNamespace(j, path, node.object)
  );
}

// The fast-check export that a named reference designates: `check` for `fc.check` or for `check` imported from
// fast-check.
export function namedFastCheckExport(j: JSCodeshift, path: ASTPath, node: unknown): string | undefined {
  if (isNamedFastCheckMember(j, path, node)) {
    return node.property.name;
  }
  const binding = resolveImport(j, path, node);
  if (binding?.source === 'fast-check' && !binding.typeOnly) {
    return binding.namedExport;
  }
}

export function isAssertionRunner(name: string | undefined): name is 'assert' | 'check' {
  return name === 'assert' || name === 'check';
}

export function isPropertyFactory(name: string | undefined): boolean {
  return name === 'property' || name === 'asyncProperty';
}

function namedFactory(j: JSCodeshift, definition: ASTPath): string | undefined {
  if (j.CallExpression.check(definition.node)) {
    return namedFastCheckExport(j, definition, definition.node.callee);
  }
}

// The fast-check export that builds the input, as `property` for `const input = fc.property(...)`.
// Sampling may rely only on a stable initializer.
export function constantInputNamedFactory(j: JSCodeshift, input: ASTPath): string | undefined {
  const binding = j.Identifier.check(input.node) ? findBinding(j, input, input.node.name) : undefined;
  const declaration = binding?.name === 'id' ? binding.parent : undefined;
  return namedFactory(j, isConstIdentifierDeclarator(j, declaration) ? declaration.get('init') : input);
}

// Like constantInputNamedFactory, but also reads the initializer of a let or var.
// propertyToAsyncProperty only uses this to avoid adding a second await around an
// already asynchronous factory, including one initially assigned to let or var.
export function initialInputNamedFactory(j: JSCodeshift, input: ASTPath): string | undefined {
  const binding = j.Identifier.check(input.node) ? findBinding(j, input, input.node.name) : undefined;
  const declaration = binding?.name === 'id' ? binding.parent : undefined;
  return namedFactory(j, j.VariableDeclarator.check(declaration?.node) ? declaration.get('init') : input);
}

// Like namedFastCheckExport, but also resolves `fc.check` for `const fc = require('fast-check')`.
// Only plugin migrations support CommonJS today. The other transforms rename ES imports,
// add ES imports, or emit namespace-qualified TypeScript types; recognizing require there alone is unsafe.
export function namedFastCheckExportOrRequire(j: JSCodeshift, path: ASTPath, node: unknown): string | undefined {
  const name = namedFastCheckExport(j, path, node);
  if (name) {
    return name;
  }
  // Also recognize const fc = require('fast-check').
  const member = node;
  if (!isNamedMember(j, member) || !j.Identifier.check(member.object)) {
    return;
  }
  const declaration = findBinding(j, path, member.object.name)?.parent;
  if (!isConstIdentifierDeclarator(j, declaration)) {
    return;
  }
  const init = declaration.node.init;
  if (
    j.CallExpression.check(init) &&
    j.Identifier.check(init.callee) &&
    init.callee.name === 'require' &&
    !findBindings(j, declaration, 'require') &&
    init.arguments.length === 1 &&
    j.StringLiteral.check(init.arguments[0]) &&
    init.arguments[0].value === 'fast-check'
  ) {
    return member.property.name;
  }
}
