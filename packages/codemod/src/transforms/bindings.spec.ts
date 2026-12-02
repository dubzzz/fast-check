import jscodeshift from 'jscodeshift';
import { describe, expect, it } from 'vitest';
import { findBinding, findBindings, findSingleConstBinding, referencesOf } from './bindings.js';

const j = jscodeshift.withParser('ts');

describe('referencesOf', () => {
  it.each([
    ['const object = { [prop]: 1 };', [['ObjectProperty', 'key']]],
    ['const object = { prop };', [['ObjectProperty', 'value']]],
    ['object[prop];', [['MemberExpression', 'property']]],
    ['export { prop as factory };', [['ExportSpecifier', 'local']]],
    ['use(prop);', [['CallExpression', 0]]],
    ['const object = { prop: 1 };', []],
    ['object.prop;', []],
    ["export { prop } from 'elsewhere';", []],
    ['{ const prop = other; use(prop); }', []],
    ['for (const prop of others) use(prop);', []],
    ['function inner(prop) { return prop; }', []],
    ['{ const prop = other; use(prop); } use(prop);', [['CallExpression', 0]]],
  ] as const)('should identify binding references in %s', (source, expected) => {
    // Arrange
    const root = j(`import { property as prop } from 'fast-check'; ${source}`);
    const binding = root.find(j.ImportSpecifier).paths()[0].get('local');

    // Act
    const references = referencesOf(j, binding);

    // Assert
    expect(references.map((ref) => [ref.parent.node.type, ref.name])).toEqual(expected);
  });
});

describe('findSingleConstBinding', () => {
  it('should return the identifier of a single const declarator', () => {
    // Arrange
    const root = j('const value = 1; use(value);');
    const call = root.find(j.CallExpression).paths()[0];
    const identifier = root.find(j.VariableDeclarator).nodes()[0].id;

    // Act
    const binding = findSingleConstBinding(j, call, 'value');

    // Assert
    expect(binding?.node).toBe(identifier);
  });

  it.each([
    'const value = 1, second = 2;',
    'const first = 1, value = 2;',
    'const { value } = object;',
    'const [value] = array;',
    'let value = 1;',
    'var value = 1;',
    '',
  ])('should reject a name without a single const declarator in %s', (declaration) => {
    // Arrange
    const root = j(`${declaration} use(value);`);
    const call = root.find(j.CallExpression).paths()[0];

    // Act
    const binding = findSingleConstBinding(j, call, 'value');

    // Assert
    expect(binding).toBeUndefined();
  });
});

describe('findBindings', () => {
  it.each([
    ['inside', 'type', 'type'],
    ['outside', 'type', undefined],
    ['inside', 'value', 'value'],
    ['outside', 'value', 'value'],
  ] as const)('should resolve %s references in the %s namespace', (location, namespace, expectedKind) => {
    // Arrange
    const root = j('const Random = factory; { interface Random {} inside(Random); } outside(Random);');
    const call = root.find(j.CallExpression, { callee: { name: location } }).paths()[0];
    const value = root.find(j.VariableDeclarator).nodes()[0].id;
    const type = root.find(j.TSInterfaceDeclaration).nodes()[0].id;
    const expected = expectedKind === 'type' ? [type] : expectedKind === 'value' ? [value] : undefined;

    // Act
    const bindings = findBindings(j, call, 'Random', namespace);

    // Assert
    expect(bindings?.map((binding) => binding.node)).toEqual(expected);
  });
});

describe('findBinding', () => {
  it.each(['inside', 'outside'])('should resolve the value despite a block-local type at %s', (location) => {
    // Arrange
    const root = j('const Random = factory; { interface Random {} inside(Random); } outside(Random);');
    const call = root.find(j.CallExpression, { callee: { name: location } }).paths()[0];
    const value = root.find(j.VariableDeclarator).nodes()[0].id;

    // Act
    const binding = findBinding(j, call, 'Random');

    // Assert
    expect(binding?.node).toBe(value);
  });
});
