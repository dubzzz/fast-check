import type { ASTPath } from 'jscodeshift';
import { j, findCall } from './__test-helpers__/ast.js';
import { describe, expect, it } from 'vitest';
import { visibleNamedImport, importOfBinding, resolveImport, renameImport } from './imports.js';

describe('visibleNamedImport', () => {
  it.each([
    { uses: ['outside'], expected: 'first' },
    { uses: ['outside', 'shadowsFirst'], expected: 'second' },
    { uses: ['shadowsFirst', 'shadowsSecond'], expected: undefined },
  ] as const)('should reuse an alias visible at all of $uses', ({ uses, expected }) => {
    // Arrange
    const root = j(`import { property as other } from 'elsewhere';
      import type { property as typeOnly } from 'fast-check';
      import { type property as inlineType, property as first, property as second } from 'fast-check';
      outside(); function one(first) { shadowsFirst(); } function two(second) { shadowsSecond(); }`);
    const imports = root.find(j.ImportDeclaration);
    const calls = uses.map((name) => root.find(j.CallExpression, { callee: { name } }).paths()[0]);

    // Act
    const alias = visibleNamedImport(j, imports, 'fast-check', 'property', calls);

    // Assert
    expect(alias).toBe(expected);
  });
});

describe.each([
  { name: 'importOfBinding', resolve: (path: ASTPath) => importOfBinding(j, path) },
  { name: 'resolveImport', resolve: (path: ASTPath) => resolveImport(j, path, path.node) },
] as const)('$name', ({ resolve }) => {
  it.each([
    { declaration: "import value from 'source';", namedExport: undefined, typeOnly: false },
    { declaration: "import * as value from 'source';", namedExport: undefined, typeOnly: false },
    { declaration: "import { exported as value } from 'source';", namedExport: 'exported', typeOnly: false },
    { declaration: "import type { exported as value } from 'source';", namedExport: 'exported', typeOnly: true },
    { declaration: "import { type exported as value } from 'source';", namedExport: 'exported', typeOnly: true },
  ] as const)('should describe $declaration', ({ declaration, namedExport, typeOnly }) => {
    // Arrange
    const root = j(declaration);
    const local = root.find(j.Identifier, { name: 'value' }).paths()[0];

    // Act
    const imported = resolve(local);

    // Assert
    expect(imported).toEqual({ source: 'source', namedExport, typeOnly });
  });

  it.each(["import { 'exported' as value } from 'source';", 'const value = 1;'])(
    'should leave unsupported bindings in %s unresolved',
    (source) => {
      // Arrange
      const local = j(source).find(j.Identifier, { name: 'value' }).paths()[0];

      // Act
      const imported = resolve(local);

      // Assert
      expect(imported).toBeUndefined();
    },
  );
});

describe('resolveImport', () => {
  it('should reject a shadowed value import at its use site', () => {
    // Arrange
    const call = findCall(j("import { value } from 'source'; function f(value) { use(value); }"), 'use');

    // Act
    const imported = resolveImport(j, call, call.node.arguments[0]);

    // Assert
    expect(imported).toBeUndefined();
  });
});

describe('renameImport', () => {
  it('should preserve comments and the type-only import kind', () => {
    // Arrange
    const specifier = j("import { /* keep */ type original as local } from 'source';")
      .find(j.ImportSpecifier)
      .nodes()[0];

    // Act
    const renamed = renameImport(j, specifier, 'replacement', specifier.local);

    // Assert
    expect(renamed.imported).toMatchObject({ name: 'replacement' });
    expect(renamed.local).toBe(specifier.local);
    expect(renamed.comments).toBe(specifier.comments);
    expect(renamed).toHaveProperty('importKind', 'type');
  });
});
