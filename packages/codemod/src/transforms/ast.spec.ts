import { describe, expect, it } from 'vitest';
import { j } from './__test-helpers__/ast.js';
import {
  isConstIdentifierDeclarator,
  isEvaluatedOutsideFunction,
  isIdentifierParameter,
  isParameterList,
  isVariable,
} from './ast.js';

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

describe('isEvaluatedOutsideFunction', () => {
  it.each([
    { source: '({ [x]() {} });', expected: true },
    { source: 'class C { [x]() {} }', expected: true },
    { source: 'class C { @x method() {} }', expected: true },
    { source: '({ method(x) {} });', expected: false },
    { source: '({ method(value = x) {} });', expected: false },
    { source: '({ method() { x; } });', expected: false },
    { source: '(function () { x; });', expected: false },
  ])('should tell whether x is evaluated outside the function that holds it in $source', ({ source, expected }) => {
    // Arrange
    let child = j(source).find(j.Identifier, { name: 'x' }).paths()[0];
    while (!j.Function.check(child.parentPath.value)) {
      child = child.parentPath;
    }

    // Act
    const outside = isEvaluatedOutsideFunction(j, child);

    // Assert
    expect(outside).toBe(expected);
  });
});

describe('isParameterList', () => {
  it.each([
    { source: '({ method(x) {} });', expected: true },
    { source: '({ method(value = x) {} });', expected: true },
    { source: '({ method({ x }) {} });', expected: true },
    { source: '({ [x]() {} });', expected: false },
    { source: 'class C { @x method() {} }', expected: false },
    { source: '({ method() { x; } });', expected: false },
  ])('should tell whether x is in the parameters of the function that holds it in $source', ({ source, expected }) => {
    // Arrange
    let child = j(source).find(j.Identifier, { name: 'x' }).paths()[0];
    while (!j.Function.check(child.parentPath.value)) {
      child = child.parentPath;
    }

    // Act
    const parameters = isParameterList(j, child);

    // Assert
    expect(parameters).toBe(expected);
  });

  it('should reject the parameters of a declared function, which has no body', () => {
    // Arrange
    const params = j('declare function f(x: number): void;').find(j.TSDeclareFunction).paths()[0].get('params');

    // Act
    const parameters = isParameterList(j, params);

    // Assert
    expect(parameters).toBe(false);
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
