import { j, findCall } from './__test-helpers__/ast.js';
import { describe, expect, it } from 'vitest';
import { callbackStatements, resolveCallback, usesReceiver, usesFunctionContext } from './callbacks.js';

describe('resolveCallback', () => {
  it.each([
    ['function handler() {} use(handler);', 'FunctionDeclaration'],
    ['const handler = () => {}; use(handler);', 'ArrowFunctionExpression'],
    ['use(function () {});', 'FunctionExpression'],
    ['use(() => {});', 'ArrowFunctionExpression'],
    ['let handler = () => {}; use(handler);', undefined],
    ['use(missing);', undefined],
    ['use(object.handler);', undefined],
    ['const handler = () => {}; { const handler = other; use(handler); }', undefined],
    ['const handler = () => {}; function forward(handler) { use(handler); }', undefined],
    ['function handler(handler) { use(handler); }', undefined],
  ] as const)('should resolve the callback in %s', (source, expected) => {
    // Arrange
    const call = j(source)
      .find(j.CallExpression, { callee: { name: 'use' } })
      .paths()[0];

    // Act
    const callback = resolveCallback(j, call, call.node.arguments[0]);

    // Assert
    expect(callback?.type).toBe(expected);
  });
});

describe('usesReceiver', () => {
  it.each([
    ['this.x', true],
    ['super.method()', true],
    ['x', false],
  ] as const)('should detect receiver use in %s', (expression, expected) => {
    // Arrange
    const callback = j(`class B extends A { method() { use(() => ${expression}); } }`)
      .find(j.ArrowFunctionExpression)
      .nodes()[0];

    // Act
    const result = usesReceiver(j, callback);

    // Assert
    expect(result).toBe(expected);
  });
});

describe('callbackStatements', () => {
  it('should preserve the return value of an expression body', () => {
    // Arrange
    const callback = j('use(() => result);').find(j.ArrowFunctionExpression).nodes()[0];

    // Act
    const statements = callbackStatements(j, callback.body);

    // Assert
    expect(statements).toHaveLength(1);
    expect(statements[0]).toMatchObject({ type: 'ReturnStatement', argument: callback.body });
  });

  it('should reuse block statements', () => {
    // Arrange
    const callback = j('use(() => { work(); });').find(j.ArrowFunctionExpression).nodes()[0];
    const body = j(callback).find(j.BlockStatement).nodes()[0].body;

    // Act
    const statements = callbackStatements(j, callback.body);

    // Assert
    expect(statements).toBe(body);
  });
});

describe('usesFunctionContext', () => {
  it.each([
    ['function () { use(this); }', true],
    ['function () { use(arguments); }', true],
    ['function () { use(() => arguments); }', true],
    ['function () { use(() => this); }', true],
    ['function () { use(object.arguments); }', false],
    ['function () { use({ arguments: value }); }', false],
    ['function () { use(function () { return arguments; }); }', false],
    ['function () { use(function () { return this; }); }', false],
    ['() => value', false],
  ])('should detect context belonging to %s', (source, expected) => {
    // Arrange
    const callback = findCall(j(`use(${source});`), 'use').node.arguments[0];
    if (!j.Function.check(callback)) throw new Error('Missing callback');

    // Act
    const usesContext = usesFunctionContext(j, callback);

    // Assert
    expect(usesContext).toBe(expected);
  });
});
