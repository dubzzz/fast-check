import type { ASTPath } from 'jscodeshift';
import { j, findCall } from './__test-helpers__/ast.js';
import { describe, expect, it } from 'vitest';
import { visibleNamedImport, importOfBinding, resolveImport, renameImport } from './imports.js';

describe('visibleNamedImport', () => {
  it.each([
    [['outside'], 'first'],
    [['outside', 'shadowsFirst'], 'second'],
    [['shadowsFirst', 'shadowsSecond'], undefined],
  ] as const)('should reuse an alias visible at all of %j', (uses, expected) => {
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
  ['importOfBinding', (path: ASTPath) => importOfBinding(j, path)],
  ['resolveImport', (path: ASTPath) => resolveImport(j, path, path.node)],
] as const)('%s', (_name, resolve) => {
  it.each([
    ["import value from 'source';", undefined, false],
    ["import * as value from 'source';", undefined, false],
    ["import { exported as value } from 'source';", 'exported', false],
    ["import type { exported as value } from 'source';", 'exported', true],
    ["import { type exported as value } from 'source';", 'exported', true],
  ] as const)('should describe %s', (declaration, namedExport, typeOnly) => {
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
