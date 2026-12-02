import jscodeshift from 'jscodeshift';
import { describe, expect, it } from 'vitest';
import { visibleNamedImport } from './imports.js';

const j = jscodeshift.withParser('ts');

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
