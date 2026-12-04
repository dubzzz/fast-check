import { describe, expect, it } from 'vitest';
import { j } from './__test-helpers__/ast.js';
import { functionHeadPart, isConstIdentifierDeclarator, isIdentifierParameter, isVariable } from './ast.js';

describe('isConstIdentifierDeclarator', () => {
  it.each([
    { source: 'const value = 1;', expected: true },
    { source: 'const { value } = object;', expected: false },
    { source: 'const [value] = array;', expected: false },
    { source: 'let value = 1;', expected: false },
    { source: 'var value = 1;', expected: false },
    { source: 'function value() {}', expected: false },
  ])('should tell whether $source declares value with a const and no destructuring', ({ source, expected }) => {
    // Arrange
    const declaration = j(source).find(j.Identifier, { name: 'value' }).paths()[0].parent;

    // Act
    const accepted = isConstIdentifierDeclarator(j, declaration);

    // Assert
    expect(accepted).toBe(expected);
  });

  it('should reject a missing path', () => {
    // Arrange / Act
    const accepted = isConstIdentifierDeclarator(j, undefined);

    // Assert
    expect(accepted).toBe(false);
  });
});

describe('isIdentifierParameter', () => {
  it.each([
    { source: 'function f(x) {}', expected: true },
    { source: 'const f = function (x: number) {};', expected: true },
    { source: 'const f = (x) => x;', expected: true },
    { source: 'class C { m(x) {} }', expected: true },
    { source: 'function f(x = 1) {}', expected: false },
    { source: 'function f({ x }) {}', expected: false },
    { source: 'function f(...x) {}', expected: false },
    { source: 'function x() {}', expected: false },
    { source: 'const x = 1;', expected: false },
    { source: 'try {} catch (x) {}', expected: false },
  ])('should tell whether x is a plain parameter in $source', ({ source, expected }) => {
    // Arrange
    const identifier = j(source).find(j.Identifier, { name: 'x' }).paths()[0];

    // Act
    const parameter = isIdentifierParameter(j, identifier);

    // Assert
    expect(parameter).toBe(expected);
  });
});

describe('functionHeadPart', () => {
  it.each([
    { source: '({ [x]() {} });', expected: 'outside' },
    { source: 'class C { [x]() {} }', expected: 'outside' },
    { source: 'class C { @x method() {} }', expected: 'outside' },
    { source: '({ method(x) {} });', expected: 'parameters' },
    { source: '(function (value = x) {});', expected: 'parameters' },
    { source: '({ method() { x; } });', expected: undefined },
    { source: '({ [x]: value });', expected: undefined },
    { source: '@x class C {}', expected: undefined },
  ] as const)('should find the part of a function head that holds x in $source', ({ source, expected }) => {
    // Arrange
    const x = j(source).find(j.Identifier, { name: 'x' }).paths()[0];

    // Act
    let head: ReturnType<typeof functionHeadPart>;
    for (let p = x; p && !head; p = p.parentPath) {
      head = functionHeadPart(j, p);
    }

    // Assert
    expect(head).toBe(expected);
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
