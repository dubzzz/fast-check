import type { ASTPath, FunctionDeclaration, Identifier, JSCodeshift, VariableDeclarator } from 'jscodeshift';
import { isConstIdentifierDeclarator, isReference } from './ast.js';
import { withComments } from './comments.js';

// A region is the block, namespace body or scope path a declaration is visible in, or the key that every body of
// the same namespace shares for the members they export.
type Region = object;

const namespaceExportsByContainer = new WeakMap<Region, Map<string, Region>>();

// TypeScript merges the bodies of a namespace declared several times in the same region: what one body exports is
// visible in all of them, but not outside the namespace.
function namespaceExports(j: JSCodeshift, body: ASTPath): Region {
  const segments: string[] = [];
  let declaration = body.parent;
  for (;;) {
    const id = declaration.node.id;
    const segment = j.Identifier.check(id) ? id.name : j.StringLiteral.check(id) ? `'${id.value}'` : undefined;
    if (segment === undefined) {
      return body;
    }
    segments.unshift(segment);
    if (!j.TSModuleDeclaration.check(declaration.parent.node)) {
      break;
    }
    declaration = declaration.parent; // namespace A.B nests the declaration of B in the one of A
  }
  const container = bindingRegion(j, declaration, declaration.scope.path);
  const keys = namespaceExportsByContainer.get(container) ?? new Map<string, Region>();
  namespaceExportsByContainer.set(container, keys);
  const name = segments.join('.');
  const key = keys.get(name) ?? {};
  keys.set(name, key);
  return key;
}

// ast-types groups block, loop and namespace declarations into the surrounding function or program.
function bindingRegion(j: JSCodeshift, binding: ASTPath, scope: ASTPath): Region {
  let functionScoped = false;
  for (let child = binding, p = binding.parent; p && p !== scope; child = p, p = p.parent) {
    if (j.TSModuleBlock.check(p.node)) {
      // A namespace body is a function scope: even its var declarations stay inside
      return j.ExportNamedDeclaration.check(child.node) ? namespaceExports(j, p) : p;
    }
    if (functionScoped) {
      continue;
    }
    if (j.VariableDeclaration.check(p.node) && p.node.kind === 'var') {
      functionScoped = true;
      continue;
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
  const enclosing = new Set<Region>();
  for (let p = path; p; p = p.parentPath) {
    enclosing.add(p);
    if (j.TSModuleBlock.check(p.value)) {
      enclosing.add(namespaceExports(j, p));
    }
  }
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

export function findFunctionOrConstDeclaration(
  j: JSCodeshift,
  path: ASTPath,
  identifier: Identifier,
): FunctionDeclaration | VariableDeclarator | undefined {
  const declaration = findBinding(j, path, identifier.name)?.parent;
  if (declaration && (j.FunctionDeclaration.check(declaration.node) || isConstIdentifierDeclarator(j, declaration))) {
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
