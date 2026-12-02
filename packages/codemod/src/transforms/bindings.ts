import type { ASTPath, FunctionDeclaration, Identifier, JSCodeshift, VariableDeclarator } from 'jscodeshift';
import { withComments } from './comments.js';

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

// ast-types groups block and loop declarations into the surrounding function or program.
function bindingRegion(j: JSCodeshift, binding: ASTPath, scope: ASTPath): ASTPath {
  for (let p = binding.parent; p && p !== scope; p = p.parent) {
    if (j.VariableDeclaration.check(p.node) && p.node.kind === 'var') {
      return scope;
    }
    if (
      j.BlockStatement.check(p.node) ||
      j.ForStatement.check(p.node) ||
      j.ForInStatement.check(p.node) ||
      j.ForOfStatement.check(p.node)
    ) {
      return p;
    }
    if (j.SwitchCase.check(p.node)) {
      return p.parentPath; // all cases share one lexical scope
    }
  }
  return scope;
}

export function findBindings(
  j: JSCodeshift,
  path: ASTPath,
  name: string,
  namespace: 'value' | 'type' = 'value',
): ASTPath[] | undefined {
  const enclosing = new Set<ASTPath>();
  for (let p = path; p; p = p.parentPath) enclosing.add(p);
  for (let scope = path.scope; scope; scope = scope.parent) {
    const names = namespace === 'type' ? scope.getTypes() : scope.getBindings();
    if (!Object.hasOwn(names, name)) {
      continue;
    }
    const bindings: ASTPath[] = names[name];
    const regions = new Map<ASTPath, ASTPath[]>();
    for (const binding of bindings) {
      const region = bindingRegion(j, binding, scope.path);
      const group = regions.get(region) ?? [];
      group.push(binding);
      regions.set(region, group);
    }
    // Inner lexical declarations shadow outer ones even when ast-types groups them into one scope.
    for (const region of enclosing) {
      const visible = regions.get(region);
      if (visible) {
        return visible;
      }
    }
  }
}

export function findBinding(j: JSCodeshift, path: ASTPath, name: string): ASTPath<Identifier> | undefined {
  const bindings = findBindings(j, path, name);
  // ast-types records value bindings at their identifier paths.
  return bindings?.length === 1 ? (bindings[0] as ASTPath<Identifier>) : undefined;
}

export function referencesOf(j: JSCodeshift, binding: ASTPath<Identifier>): ASTPath<Identifier>[] {
  const { name } = binding.node;
  return j(binding.scope.path)
    .find(j.Identifier, { name })
    .filter(
      (ref) => ref.node !== binding.node && isReference(j, ref) && findBinding(j, ref, name)?.node === binding.node,
    )
    .paths();
}

// Replace identifier paths rather than changing shared shorthand/export nodes in place.
export function renameReferences(j: JSCodeshift, references: readonly ASTPath<Identifier>[], name: string): void {
  for (const path of references) {
    if (path.node.name === name) continue;
    const parent = path.parent.node;
    if ((j.Property.check(parent) || j.ObjectProperty.check(parent)) && parent.shorthand) {
      parent.shorthand = false;
    }
    const renamed = withComments(j.identifier(name), path.node);
    if (j.ExportSpecifier.check(parent)) {
      path.parent.replace(j.exportSpecifier.from({ ...parent, local: renamed }));
    } else {
      path.replace(renamed);
    }
  }
}

// The common primitive for a directly named const declaration. Constraints on the
// statement (single declarator, export status, comments) belong to the migration.
export function constBinding(j: JSCodeshift, declarator: ASTPath | undefined): ASTPath<Identifier> | undefined {
  if (
    j.VariableDeclarator.check(declarator?.node) &&
    j.Identifier.check(declarator.node.id) &&
    j.VariableDeclaration.check(declarator.parent.node) &&
    declarator.parent.node.kind === 'const'
  ) {
    return declarator.get('id');
  }
}

export function findFunctionOrConstDeclaration(
  j: JSCodeshift,
  path: ASTPath,
  identifier: Identifier,
): FunctionDeclaration | VariableDeclarator | undefined {
  const declaration = findBinding(j, path, identifier.name)?.parent;
  if (declaration && (j.FunctionDeclaration.check(declaration.node) || constBinding(j, declaration))) {
    return declaration.node;
  }
}

export function localConstBinding(j: JSCodeshift, initializer: ASTPath): ASTPath<Identifier> | undefined {
  const declaration = initializer.parent;
  const binding = constBinding(j, declaration);
  if (
    binding &&
    declaration.node.init === initializer.node &&
    !j.ExportNamedDeclaration.check(declaration.parent.parent.node)
  ) {
    return binding;
  }
}
