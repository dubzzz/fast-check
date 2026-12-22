import type { ASTPath, Identifier, JSCodeshift, MemberExpression } from 'jscodeshift';
import { isNamedMember, isConstIdentifierDeclarator } from './ast.js';
import { findBinding, findBindings } from './bindings.js';
import { resolveImport } from './imports.js';
import type { ImportBinding } from './imports.js';

// Packages connecting fast-check to a test runner. Each one re-exports the whole fast-check namespace as `fc`.
const testRunnerPackages = ['@fast-check/ava', '@fast-check/jest', '@fast-check/jest/worker', '@fast-check/vitest'];

// Whether an import gives the whole fast-check namespace, values and types included.
export function importsFastCheckNamespace({ source, namedExport }: ImportBinding): boolean {
  return source === 'fast-check'
    ? namedExport === undefined
    : namedExport === 'fc' && testRunnerPackages.includes(source);
}

// The lookups below resolve named references only: an identifier, as `check`, or a member written with a dot, as
// `fc.check`. Computed access, as `fc['check']`, reaches the same export at runtime but is not resolved: the
// transforms read and rewrite these references as identifiers.

export function isFastCheckNamespace(j: JSCodeshift, path: ASTPath, node: unknown): node is Identifier {
  const binding = resolveImport(j, path, node);
  return binding !== undefined && !binding.typeOnly && importsFastCheckNamespace(binding);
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

// The fast-check export that builds the input, as `property` for `const input = fc.property(...)`.
// Sampling may rely only on a stable initializer.
export function constantInputNamedFactory(j: JSCodeshift, input: ASTPath): string | undefined {
  const declaration = j.Identifier.check(input.node) ? findBinding(j, input, input.node.name)?.parent : undefined;
  const definition = isConstIdentifierDeclarator(j, declaration) ? declaration.get('init') : input;
  if (j.CallExpression.check(definition.node)) {
    return namedFastCheckExport(j, definition, definition.node.callee);
  }
}

// An identifier declared as `const fc = require('fast-check')`, with the `require` of CommonJS.
function isRequiredFastCheck(j: JSCodeshift, path: ASTPath, node: unknown): boolean {
  const declaration = j.Identifier.check(node) ? findBinding(j, path, node.name)?.parent : undefined;
  const init = isConstIdentifierDeclarator(j, declaration) ? declaration.node.init : undefined;
  return (
    j.CallExpression.check(init) &&
    j.Identifier.check(init.callee) &&
    init.callee.name === 'require' &&
    init.arguments.length === 1 &&
    j.StringLiteral.check(init.arguments[0]) &&
    init.arguments[0].value === 'fast-check' &&
    !findBindings(j, declaration, 'require')
  );
}

// Like namedFastCheckExport, but also resolves `fc.check` for `const fc = require('fast-check')`.
// Only plugin migrations support CommonJS today. The other transforms rename ES imports,
// add ES imports, or emit namespace-qualified TypeScript types; recognizing require there alone is unsafe.
export function namedFastCheckExportOrRequire(j: JSCodeshift, path: ASTPath, node: unknown): string | undefined {
  const name = namedFastCheckExport(j, path, node);
  const required = name === undefined && isNamedMember(j, node) && isRequiredFastCheck(j, path, node.object);
  return required ? node.property.name : name;
}
