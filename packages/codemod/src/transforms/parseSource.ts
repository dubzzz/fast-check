import type { Collection, JSCodeshift } from 'jscodeshift';

export function parseSource(j: JSCodeshift, source: string): Collection {
  const root = j(source);
  if (!source.includes('catch')) {
    return root;
  }
  const catches = root
    .find(j.CatchClause)
    .filter(({ node }) => !j.Identifier.check(node.param))
    .paths()
    .map((path) => ({ path, param: path.node.param }));
  if (!catches.some(({ param }) => param === null)) {
    return root;
  }

  // ast-types#944: scan each catch's own bindings using its actual pattern.
  // An empty pattern binds no names and avoids passing null to addPattern.
  try {
    for (const { path, param } of catches) {
      if (param === null) {
        path.get('param').replace(j.objectPattern([]));
      }
      path.scope.scan();
      // ast-types only visits a catch body from its enclosing scope when the
      // parameter is an Identifier. Include enclosing destructuring catches too.
      path.get('param').replace(j.identifier('<optional catch binding>'));
    }
    for (const { path } of catches) {
      for (let scope = path.scope.parent; scope; scope = scope.parent) scope.scan();
    }
  } finally {
    for (const { path, param } of catches) path.get('param').replace(param);
  }
  return root;
}
