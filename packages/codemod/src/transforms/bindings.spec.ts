import { describe, expect, it } from 'vitest';
import { findCall, j } from './__test-helpers__/ast.js';
import {
  findBinding,
  findBindings,
  localConstBinding,
  constBinding,
  isVariable,
  referencesOf,
  renameReferences,
} from './bindings.js';

describe('referencesOf', () => {
  // Each reference is given as [type of its parent node, where it sits in that parent], 0 being the first call argument
  it.each([
    { source: 'const object = { [prop]: 1 };', expected: [['ObjectProperty', 'key']] },
    { source: 'const object = { prop };', expected: [['ObjectProperty', 'value']] },
    { source: 'object[prop];', expected: [['MemberExpression', 'property']] },
    { source: 'export { prop as factory };', expected: [['ExportSpecifier', 'local']] },
    { source: 'use(prop);', expected: [['CallExpression', 0]] },
    { source: 'const object = { prop: 1 };', expected: [] },
    { source: 'object.prop;', expected: [] },
    { source: '{ const prop = other; use(prop); }', expected: [] },
    { source: 'for (const prop of others) use(prop);', expected: [] },
    { source: 'function inner(prop) { return prop; }', expected: [] },
    { source: '{ const prop = other; use(prop); } use(prop);', expected: [['CallExpression', 0]] },
  ] as const)('should identify binding references in $source', ({ source, expected }) => {
    // Arrange
    const root = j(`import { property as prop } from 'fast-check'; ${source}`);
    const binding = root.find(j.ImportSpecifier).paths()[0].get('local');

    // Act
    const references = referencesOf(j, binding);

    // Assert
    expect(references.map((ref) => [ref.parent.node.type, ref.name])).toEqual(expected);
  });
});

describe('constBinding', () => {
  it('should return the identifier of a direct const declarator', () => {
    // Arrange
    const root = j('const value = 1; use(value);');
    const call = root.find(j.CallExpression).paths()[0];
    const identifier = root.find(j.VariableDeclarator).nodes()[0].id;

    // Act
    const binding = constBinding(j, findBinding(j, call, 'value')?.parent);

    // Assert
    expect(binding?.node).toBe(identifier);
  });

  it.each(['const { value } = object;', 'const [value] = array;', 'let value = 1;', 'var value = 1;', ''])(
    'should reject a name without a direct const declarator in %s',
    (declaration) => {
      // Arrange
      const root = j(`${declaration} use(value);`);
      const call = root.find(j.CallExpression).paths()[0];

      // Act
      const binding = constBinding(j, findBinding(j, call, 'value')?.parent);

      // Assert
      expect(binding).toBeUndefined();
    },
  );
});

describe('findBindings', () => {
  it.each([
    { location: 'inside', namespace: 'type', expectedKind: 'type' },
    { location: 'outside', namespace: 'type', expectedKind: undefined },
    { location: 'inside', namespace: 'value', expectedKind: 'value' },
    { location: 'outside', namespace: 'value', expectedKind: 'value' },
  ] as const)(
    'should resolve $location references in the $namespace namespace',
    ({ location, namespace, expectedKind }) => {
      // Arrange
      const root = j('const Random = factory; { interface Random {} inside(Random); } outside(Random);');
      const call = findCall(root, location);
      const value = root.find(j.VariableDeclarator).nodes()[0].id;
      const type = root.find(j.TSInterfaceDeclaration).nodes()[0].id;
      const expectedBindings = { type: [type], value: [value], missing: undefined };
      const expected = expectedBindings[expectedKind ?? 'missing'];

      // Act
      const bindings = findBindings(j, call, 'Random', namespace);

      // Assert
      expect(bindings?.map((binding) => binding.node)).toEqual(expected);
    },
  );
  it.each([
    {
      // All the cases of a switch share one block scope, so case 1 sees the const declared in case 0
      source: 'const x = outer; switch (value) { case 0: const x = inner; break; case 1: use(x); }',
      parentType: 'VariableDeclarator',
      initializer: 'inner',
    },
    {
      source: 'const x = outer; for (let x = inner; condition;) { use(x); }',
      parentType: 'VariableDeclarator',
      initializer: 'inner',
    },
    {
      source: 'const x = outer; for (const x of values) { use(x); }',
      parentType: 'VariableDeclarator',
      initializer: undefined,
    },
    {
      source: 'const x = outer; for (const x of values) {} use(x);',
      parentType: 'VariableDeclarator',
      initializer: 'outer',
    },
    { source: 'const x = outer; try {} catch (x) { use(x); }', parentType: 'CatchClause', initializer: undefined },
    { source: '{ var x = inner; } use(x);', parentType: 'VariableDeclarator', initializer: 'inner' },
    {
      source: 'const x = outer; { function x() {} use(x); }',
      parentType: 'FunctionDeclaration',
      initializer: undefined,
    },
    { source: 'const x = outer; { class x {} use(x); }', parentType: 'ClassDeclaration', initializer: undefined },
    {
      source: 'const x = outer; const D = class x { method(x) { use(x); } };',
      parentType: 'ClassMethod',
      initializer: undefined,
    },
    {
      source: 'function x(value: string): void; function x(value: number): void; function x(value: unknown) {} use(x);',
      parentType: 'FunctionDeclaration',
      initializer: undefined,
    },
  ] as const)('should resolve the closest declaration in $source', ({ source, parentType, initializer }) => {
    // Arrange
    const call = findCall(j(source), 'use');

    // Act
    const bindings = findBindings(j, call, 'x');
    const binding = findBinding(j, call, 'x');

    // Assert
    expect(bindings).toHaveLength(1);
    expect(binding?.parent.node.type).toBe(parentType);
    expect(binding?.parent.node.init?.name).toBe(initializer);
  });

  it.each(['var x; var x; use(x);', 'function f() { var x; var x; use(x); }'])(
    'should leave ambiguous declarations unresolved in %s',
    (source) => {
      // Arrange
      const call = findCall(j(source), 'use');

      // Act
      const binding = findBinding(j, call, 'x');

      // Assert
      expect(binding).toBeUndefined();
    },
  );
});

describe('findBinding', () => {
  it.each(['inside', 'outside'])('should resolve the value despite a block-local type at %s', (location) => {
    // Arrange
    const root = j('const Random = factory; { interface Random {} inside(Random); } outside(Random);');
    const call = findCall(root, location);
    const value = root.find(j.VariableDeclarator).nodes()[0].id;

    // Act
    const binding = findBinding(j, call, 'Random');

    // Assert
    expect(binding?.node).toBe(value);
  });
});

describe('isVariable', () => {
  it.each([
    { source: "import { x as local } from 'module';", field: 'imported', expected: false },
    { source: "import { remote as x } from 'module';", field: 'local', expected: true },
    { source: "import x from 'module';", field: 'local', expected: true },
    { source: "import * as x from 'module';", field: 'local', expected: true },
    { source: 'const x = 1; export { x as remote };', field: 'local', expected: true },
    { source: "export { x as remote } from 'module';", field: 'local', expected: false },
    { source: 'const local = 1; export { local as x };', field: 'exported', expected: false },
    { source: 'object.x;', field: 'property', expected: false },
    { source: 'object[x];', field: 'property', expected: true },
    { source: 'const object = { x: value };', field: 'key', expected: false },
    { source: 'const object = { [x]: value };', field: 'key', expected: true },
    { source: 'const object = { x };', field: 'value', expected: true },
    { source: 'class C { x = 1; }', field: 'key', expected: false },
    { source: 'class C { [x] = 1; }', field: 'key', expected: true },
    { source: 'interface T { x: string; }', field: 'key', expected: false },
    { source: 'interface T { x(): void; }', field: 'key', expected: false },
    { source: 'type T = Namespace.x;', field: 'right', expected: false },
    { source: 'type T = x.Member;', field: 'left', expected: true },
    { source: 'x: while (true) { break x; }', field: 'label', expected: false },
  ] as const)('should classify $source at $field', ({ source, field, expected }) => {
    // Arrange
    const root = j(source);
    const identifier = root
      .find(j.Identifier, { name: 'x' })
      .paths()
      .find((path) => path.name === field)!;

    // Act
    const variable = isVariable(j, identifier);

    // Assert
    expect(variable).toBe(expected);
  });
});

describe('renameReferences', () => {
  it.each([
    { source: 'use({ value });', expected: 'use({ value: renamed });' },
    { source: 'use({ value: value });', expected: 'use({ value: renamed });' },
    { source: 'use({ [value]: value });', expected: 'use({ [renamed]: renamed });' },
    { source: 'export { value };', expected: 'export { renamed as value };' },
    { source: 'export { value as publicName };', expected: 'export { renamed as publicName };' },
    { source: 'use(/* keep */ value);', expected: 'use(/* keep */ renamed);' },
    {
      source: 'function f(value) { use(value); } use(value);',
      expected: 'function f(value) { use(value); } use(renamed);',
    },
  ])('should preserve keys, export names and comments when renaming $source', ({ source, expected }) => {
    // Arrange
    const prefix = 'const value = 1; ';
    const root = j(prefix + source);
    const binding = root.find(j.VariableDeclarator).paths()[0].get('id');
    const references = referencesOf(j, binding);

    // Act
    renameReferences(j, references, 'renamed');
    const printed = root.toSource();

    // Assert
    expect(printed).toBe(prefix + expected);
  });
});

describe('localConstBinding', () => {
  it.each([
    { source: 'const value = make();', expected: 'value' },
    { source: 'const first = 1, value = make();', expected: 'value' },
    { source: 'export const value = make();', expected: undefined },
    { source: 'let value = make();', expected: undefined },
    { source: 'const { value } = make();', expected: undefined },
    { source: 'const value = wrap(make());', expected: undefined },
  ] as const)('should identify a local constant initialized directly by a call in $source', ({ source, expected }) => {
    // Arrange
    const call = findCall(j(source), 'make');

    // Act
    const binding = localConstBinding(j, call);

    // Assert
    expect(binding?.node.name).toBe(expected);
  });
});
