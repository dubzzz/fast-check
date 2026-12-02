import { describe, expect, it, vi } from 'vitest';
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
    ['inside', 'type', 'type'],
    ['outside', 'type', undefined],
    ['inside', 'value', 'value'],
    ['outside', 'value', 'value'],
  ] as const)('should resolve %s references in the %s namespace', (location, namespace, expectedKind) => {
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
  });
  it.each([
    [
      'const x = outer; switch (value) { case 0: const x = inner; break; case 1: use(x); }',
      'VariableDeclarator',
      'inner',
    ],
    ['const x = outer; for (let x = inner; condition;) { use(x); }', 'VariableDeclarator', 'inner'],
    ['const x = outer; for (const x of values) { use(x); }', 'VariableDeclarator', undefined],
    ['const x = outer; for (const x of values) {} use(x);', 'VariableDeclarator', 'outer'],
    ['const x = outer; try {} catch (x) { use(x); }', 'CatchClause', undefined],
    ['{ var x = inner; } use(x);', 'VariableDeclarator', 'inner'],
    ['const x = outer; { function x() {} use(x); }', 'FunctionDeclaration', undefined],
    ['const x = outer; { class x {} use(x); }', 'ClassDeclaration', undefined],
    ['const x = outer; const D = class x { method() { use(x); } };', 'ClassExpression', undefined],
    ['const x = outer; const D = class x { method(x) { use(x); } };', 'ClassMethod', undefined],
    ['const x = outer; { enum x { A } use(x); }', 'TSEnumDeclaration', undefined],
    ['const x = outer; { enum x { A } } use(x);', 'VariableDeclarator', 'outer'],
    ['const x = outer; const f = function x() { use(x); };', 'FunctionExpression', undefined],
    [
      'function x(value: string): void; function x(value: number): void; function x(value: unknown) {} use(x);',
      'FunctionDeclaration',
      undefined,
    ],
  ] as const)('should resolve the closest declaration in %s', (source, parentType, initializer) => {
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
    ["import { x as local } from 'module';", 'imported', false],
    ["import { remote as x } from 'module';", 'local', true],
    ["import x from 'module';", 'local', true],
    ["import * as x from 'module';", 'local', true],
    ['const x = 1; export { x as remote };', 'local', true],
    ["export { x as remote } from 'module';", 'local', false],
    ['const local = 1; export { local as x };', 'exported', false],
    ['object.x;', 'property', false],
    ['object[x];', 'property', true],
    ['const object = { x: value };', 'key', false],
    ['const object = { [x]: value };', 'key', true],
    ['const object = { x };', 'value', true],
    ['class C { x = 1; }', 'key', false],
    ['class C { [x] = 1; }', 'key', true],
    ['interface T { x: string; }', 'key', false],
    ['interface T { x(): void; }', 'key', false],
    ['type T = Namespace.x;', 'right', false],
    ['type T = x.Member;', 'left', true],
    ['x: while (true) { break x; }', 'label', false],
  ] as const)('should classify %s at %s', (source, field, expected) => {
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
    ['use({ value });', 'use({ value: renamed });'],
    ['use({ value: value });', 'use({ value: renamed });'],
    ['use({ [value]: value });', 'use({ [renamed]: renamed });'],
    ['export { value };', 'export { renamed as value };'],
    ['export { value as publicName };', 'export { renamed as publicName };'],
    ['use(/* keep */ value);', 'use(/* keep */ renamed);'],
    ['function f(value) { use(value); } use(value);', 'function f(value) { use(value); } use(renamed);'],
  ])('should preserve keys, export names and comments when renaming %s', (source, expected) => {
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
    ['const value = make();', 'value'],
    ['const first = 1, value = make();', 'value'],
    ['export const value = make();', undefined],
    ['let value = make();', undefined],
    ['const { value } = make();', undefined],
    ['const value = wrap(make());', undefined],
  ] as const)('should identify a local constant initialized directly by a call in %s', (source, expected) => {
    // Arrange
    const call = findCall(j(source), 'make');

    // Act
    const binding = localConstBinding(j, call);

    // Assert
    expect(binding?.node.name).toBe(expected);
  });
});
