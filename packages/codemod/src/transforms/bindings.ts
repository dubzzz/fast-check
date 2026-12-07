import type {
  ASTPath,
  FunctionDeclaration,
  Identifier,
  JSCodeshift,
  TSModuleBlock,
  TSModuleDeclaration,
  VariableDeclarator,
} from 'jscodeshift';
import { isConstIdentifierDeclarator, isEvaluatedOutsideFunction, isParameterList, isVariable } from './ast.js';
import { withComments } from './comments.js';

// A region is the block, namespace body or scope path a declaration is visible in, or the key that every body of
// the same namespace shares for the members they export.
type Region = object;

const namespaceExportsByContainer = new WeakMap<Region, Map<string, Region>>();

// TypeScript merges the bodies of a namespace declared several times in the same region: what one body exports is
// visible in all of them, but not outside the namespace.
function namespaceExports(j: JSCodeshift, declaration: ASTPath<TSModuleDeclaration>): Region {
  const { id } = declaration.node;
  const name = j.Identifier.check(id) ? id.name : j.StringLiteral.check(id) ? `'${id.value}'` : undefined;
  if (name === undefined) {
    return declaration;
  }
  // namespace A.B nests the declaration of B in the one of A, and is equivalent to A exporting B
  const container = j.TSModuleDeclaration.check(declaration.parent.node)
    ? namespaceExports(j, declaration.parent)
    : bindingRegion(j, declaration, declaration.scope.path);
  const keys = namespaceExportsByContainer.get(container) ?? new Map<string, Region>();
  namespaceExportsByContainer.set(container, keys);
  const key = keys.get(name) ?? {};
  keys.set(name, key);
  return key;
}

// What a declare namespace or declare module declares is exported, with or without the export keyword, unless its
// body holds an export declaration such as export {}.
function isImplicitlyExported(j: JSCodeshift, body: ASTPath<TSModuleBlock>): boolean {
  const hasExportDeclaration = body.node.body.some(
    (statement) =>
      (j.ExportNamedDeclaration.check(statement) && !statement.declaration) ||
      j.ExportAllDeclaration.check(statement) ||
      j.TSExportAssignment.check(statement),
  );
  if (hasExportDeclaration) {
    return false;
  }
  for (let p = body.parent; p; p = p.parent) {
    if (j.TSModuleDeclaration.check(p.node) && p.node.declare) {
      return true;
    }
  }
  return false;
}

// ast-types groups block, loop and namespace declarations into the surrounding function or program.
function bindingRegion(j: JSCodeshift, binding: ASTPath, scope: ASTPath): Region {
  let functionScoped = false;
  for (let child = binding, p = binding.parent; p && p !== scope; child = p, p = p.parent) {
    if (j.TSModuleBlock.check(p.node)) {
      // A namespace body is a function scope: even its var declarations stay inside
      const exported = j.ExportNamedDeclaration.check(child.node) || isImplicitlyExported(j, p);
      return exported ? namespaceExports(j, p.parent) : p;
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

// Whether `binding` is declared in the body of the function at `owner`, rather than in its head.
function isInBody(owner: ASTPath, binding: ASTPath): boolean {
  for (let p = binding; p.parentPath; p = p.parentPath) {
    if (p.parentPath.value === owner.value) {
      return p.name === 'body';
    }
  }
  return false;
}

export function findBindings(
  j: JSCodeshift,
  path: ASTPath,
  name: string,
  namespace: 'value' | 'type' = 'value',
): ASTPath[] | undefined {
  const enclosing = new Set<Region>();
  // The scopes of the methods whose key or decorators hold the path: their parameters and their body are not visible
  // from it.
  const outside = new Set<ASTPath['scope']>();
  // The scopes of the functions whose parameters hold the path: their body is not visible from it.
  const parameters = new Set<ASTPath['scope']>();
  for (let p = path; p; p = p.parentPath) {
    enclosing.add(p);
    if (isEvaluatedOutsideFunction(j, p)) {
      outside.add(p.parentPath.scope);
    } else if (isParameterList(j, p)) {
      parameters.add(p.parentPath.scope);
    }
    if (j.TSModuleDeclaration.check(p.value)) {
      enclosing.add(namespaceExports(j, p as ASTPath<TSModuleDeclaration>));
    }
  }
  for (let scope = path.scope; scope; scope = scope.parent) {
    if (outside.has(scope)) {
      continue;
    }
    const names = namespace === 'type' ? scope.getTypes() : scope.getBindings();
    let bindings: ASTPath[] = Object.hasOwn(names, name) ? [...names[name]] : [];
    // ast-types omits named class-expression bindings and TypeScript enums.
    if (j.ClassExpression.check(scope.path.node) && scope.path.node.id?.name === name) {
      bindings.push(scope.path.get('id'));
    }
    bindings.push(...(enumBindings(j, scope).get(name) ?? []));
    if (parameters.has(scope)) {
      bindings = bindings.filter((binding) => !isInBody(scope.path, binding));
    }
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
