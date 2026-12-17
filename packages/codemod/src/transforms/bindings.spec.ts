import { describe, expect, it, vi } from 'vitest';
import { findCall, j } from './__test-helpers__/ast.js';
import { findBinding, findBindings, localConstBinding, referencesOf, renameReferences } from './bindings.js';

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
    { source: "export { prop } from 'elsewhere';", expected: [] },
    { source: '{ const prop = other; use(prop); }', expected: [] },
    { source: 'for (const prop of others) use(prop);', expected: [] },
    { source: 'function inner(prop) { return prop; }', expected: [] },
    { source: 'const object = { [prop](prop) { return prop; } };', expected: [['ObjectMethod', 'key']] },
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

describe('findBindings', () => {
  it.each(['value', 'type'] as const)('should reuse enum scans across names in the %s namespace', (namespace) => {
    // Arrange
    const root = j('enum First { A } enum Second { B } use(First, Second);');
    const call = findCall(root, 'use');
    const declarations = root.find(j.TSEnumDeclaration).nodes();
    const observedJ = Object.assign(vi.fn(j), j);

    // Act
    const first = findBindings(observedJ, call, 'First', namespace);
    const second = findBindings(observedJ, call, 'Second', namespace);
    const missing = findBindings(observedJ, call, 'Missing', namespace);
    const repeated = findBindings(observedJ, call, 'First', namespace);

    // Assert
    expect(first?.map((binding) => binding.node)).toEqual([declarations[0].id]);
    expect(second?.map((binding) => binding.node)).toEqual([declarations[1].id]);
    expect(missing).toBeUndefined();
    expect(repeated).toEqual(first);
    expect(observedJ).toHaveBeenCalledTimes(1);
  });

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
      source: 'const x = outer; const D = class x { method() { use(x); } };',
      parentType: 'ClassExpression',
      initializer: undefined,
    },
    {
      source: 'const x = outer; const D = class x { method(x) { use(x); } };',
      parentType: 'ClassMethod',
      initializer: undefined,
    },
    { source: 'const x = outer; { enum x { A } use(x); }', parentType: 'TSEnumDeclaration', initializer: undefined },
    { source: 'const x = outer; { enum x { A } } use(x);', parentType: 'VariableDeclarator', initializer: 'outer' },
    {
      source: 'const x = outer; namespace N { export enum x { A } use(x); }',
      parentType: 'TSEnumDeclaration',
      initializer: undefined,
    },
    {
      source: 'const x = outer; namespace N { export enum x { A } } use(x);',
      parentType: 'VariableDeclarator',
      initializer: 'outer',
    },
    {
      source: 'const x = outer; namespace N { export const x = inner; } use(x);',
      parentType: 'VariableDeclarator',
      initializer: 'outer',
    },
    {
      source: 'const x = outer; namespace N { { var x = inner; } use(x); }',
      parentType: 'VariableDeclarator',
      initializer: 'inner',
    },
    {
      // The bodies of a namespace share what they export, not their other declarations
      source: 'const x = outer; namespace N { export const x = inner; } namespace N { use(x); }',
      parentType: 'VariableDeclarator',
      initializer: 'inner',
    },
    {
      source: 'const x = outer; namespace N { const x = inner; } namespace N { use(x); }',
      parentType: 'VariableDeclarator',
      initializer: 'outer',
    },
    {
      source: 'const x = outer; namespace N { export const x = inner; } namespace M { use(x); }',
      parentType: 'VariableDeclarator',
      initializer: 'outer',
    },
    {
      // namespace A.B is equivalent to A exporting B
      source:
        'const x = outer; namespace A { export namespace B { export const x = inner; } } namespace A.B { use(x); }',
      parentType: 'VariableDeclarator',
      initializer: 'inner',
    },
    {
      source:
        'const x = outer; namespace A.B { export const x = inner; } namespace A { export namespace B { use(x); } }',
      parentType: 'VariableDeclarator',
      initializer: 'inner',
    },
    {
      source: 'const x = outer; namespace A { export const x = inner; } namespace A.B { use(x); }',
      parentType: 'VariableDeclarator',
      initializer: 'inner',
    },
    {
      source: 'const x = outer; namespace A { namespace B { export const x = inner; } } namespace A.B { use(x); }',
      parentType: 'VariableDeclarator',
      initializer: 'outer',
    },
    {
      // What a declare namespace declares is exported
      source: 'const x = outer; declare namespace N { const x: number; } namespace N { use(x); }',
      parentType: 'VariableDeclarator',
      initializer: undefined,
    },
    {
      source: 'const x = outer; declare namespace A { namespace B { const x: number; } } namespace A.B { use(x); }',
      parentType: 'VariableDeclarator',
      initializer: undefined,
    },
    {
      source: 'const x = outer; declare namespace N { const x: number; } use(x);',
      parentType: 'VariableDeclarator',
      initializer: 'outer',
    },
    {
      source: 'const x = outer; declare namespace N { const x: number; export {}; } namespace N { use(x); }',
      parentType: 'VariableDeclarator',
      initializer: 'outer',
    },
    {
      // The key of a method is evaluated outside the method, where its parameters are not visible
      source: 'const x = outer; const object = { [use(x)](x) {} };',
      parentType: 'VariableDeclarator',
      initializer: 'outer',
    },
    {
      // A default value does not see what the body declares
      source: 'const x = outer; const f = (value = use(x)) => { var x = inner; };',
      parentType: 'VariableDeclarator',
      initializer: 'outer',
    },
    {
      source: 'const x = outer; const f = function x(value = use(x)) {};',
      parentType: 'FunctionExpression',
      initializer: undefined,
    },
    {
      source: 'const x = outer; const f = (x, value = use(x)) => { var x = inner; };',
      parentType: 'ArrowFunctionExpression',
      initializer: undefined,
    },
    {
      source: 'const x = outer; const f = function x() { use(x); };',
      parentType: 'FunctionExpression',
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
