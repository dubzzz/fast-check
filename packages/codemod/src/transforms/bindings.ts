import type { ASTPath, FunctionDeclaration, Identifier, JSCodeshift, VariableDeclarator } from 'jscodeshift';
import { withComments } from './comments.js';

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

// These transforms preserve enum declarations. Cache all names per scope so
// repeated reference lookups do not traverse the same subtree again.
const enumBindingsByScope = new WeakMap<ASTPath['scope'], Map<string, ASTPath[]>>();

function enumBindings(j: JSCodeshift, scope: ASTPath['scope']): Map<string, ASTPath[]> {
  const cached = enumBindingsByScope.get(scope);
  if (cached) return cached;
  const bindings = new Map<string, ASTPath[]>();
  j(scope.path)
    .find(j.TSEnumDeclaration)
    .forEach((declaration) => {
      if (declaration.scope !== scope || !j.Identifier.check(declaration.node.id)) return;
      const name = declaration.node.id.name;
      const ids = bindings.get(name) ?? [];
      ids.push(declaration.get('id'));
      bindings.set(name, ids);
    });
  enumBindingsByScope.set(scope, bindings);
  return bindings;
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
    const bindings: ASTPath[] = Object.hasOwn(names, name) ? [...names[name]] : [];
    // ast-types omits named class-expression bindings and TypeScript enums.
    if (j.ClassExpression.check(scope.path.node) && scope.path.node.id?.name === name) {
      bindings.push(scope.path.get('id'));
    }
    bindings.push(...(enumBindings(j, scope).get(name) ?? []));
    const regions = Map.groupBy(bindings, (binding) => bindingRegion(j, binding, scope.path));
    // Inner lexical declarations shadow outer ones even when ast-types groups them into one scope.
    for (const region of enclosing) {
      const visible = regions.get(region);
      if (visible) {
        // A named function expression can be recorded more than once by ast-types.
        return [...new Map(visible.map((binding) => [binding.node, binding])).values()];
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
  const binding = findBinding(j, path, identifier.name);
  // A parameter and the function's own name can have the same parent declaration.
  if (binding?.name !== 'id') {
    return;
  }
  const declaration = binding.parent;
  if (j.FunctionDeclaration.check(declaration.node) || constBinding(j, declaration)) {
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
