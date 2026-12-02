import type { ASTPath, FunctionDeclaration, Identifier, JSCodeshift, VariableDeclarator } from 'jscodeshift';
import { isConstIdentifierDeclarator, isVariable } from './ast.js';
import { withComments } from './comments.js';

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
      (ref) => ref.node !== binding.node && isVariable(j, ref) && findBinding(j, ref, name)?.node === binding.node,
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

export function findFunctionOrConstDeclaration(
  j: JSCodeshift,
  path: ASTPath,
  identifier: Identifier,
): FunctionDeclaration | VariableDeclarator | undefined {
  const binding = findBinding(j, path, identifier.name);
  // A parameter and the function's own name can have the same parent declaration.
  if (binding?.name !== 'id') {
    return;
  }
  const declaration = binding.parent;
  if (j.FunctionDeclaration.check(declaration.node) || isConstIdentifierDeclarator(j, declaration)) {
    return declaration.node;
  }
}

export function localConstBinding(j: JSCodeshift, initializer: ASTPath): ASTPath<Identifier> | undefined {
  const declaration = initializer.parent;
  if (
    isConstIdentifierDeclarator(j, declaration) &&
    declaration.node.init === initializer.node &&
    !j.ExportNamedDeclaration.check(declaration.parent.parent.node)
  ) {
    return declaration.get('id');
  }
}
