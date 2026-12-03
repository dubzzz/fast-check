import type { ASTPath, JSCodeshift } from 'jscodeshift';
import { isNamedMember } from './ast.js';
import { findBinding } from './bindings.js';

export function isFastCheckNamespace(j: JSCodeshift, path: ASTPath, node: unknown): boolean {
  if (!j.Identifier.check(node)) {
    return false;
  }
  const specifier = findBinding(j, path, node.name)?.parent;
  const declaration = specifier?.parent.node;
  return (
    (j.ImportNamespaceSpecifier.check(specifier?.node) || j.ImportDefaultSpecifier.check(specifier?.node)) &&
    j.ImportDeclaration.check(declaration) &&
    declaration.source.value === 'fast-check' &&
    declaration.importKind !== 'type'
  );
}

export function memberName(j: JSCodeshift, path: ASTPath, member: unknown): string | undefined {
  if (isNamedMember(j, member) && isFastCheckNamespace(j, path, member.object)) {
    return member.property.name;
  }
}

export function importedName(j: JSCodeshift, path: ASTPath, node: unknown): string | undefined {
  if (!j.Identifier.check(node)) {
    return memberName(j, path, node);
  }
  const specifier = findBinding(j, path, node.name)?.parent;
  const declaration = specifier?.parent.node;
  if (
    j.ImportSpecifier.check(specifier?.node) &&
    j.Identifier.check(specifier.node.imported) &&
    specifier.node.importKind !== 'type' &&
    j.ImportDeclaration.check(declaration) &&
    declaration.source.value === 'fast-check' &&
    declaration.importKind !== 'type'
  ) {
    return specifier.node.imported.name;
  }
}
