import { j } from './__test-helpers__/ast.js';
import { describe, expect, it } from 'vitest';
import { callbackStatements, resolveCallback, sharesFunctionContext, usesReceiver } from './callbacks.js';

describe('resolveCallback', () => {
  it.each([
    { source: 'function handler() {} use(handler);', expected: 'FunctionDeclaration' },
    { source: 'const handler = () => {}; use(handler);', expected: 'ArrowFunctionExpression' },
    { source: 'use(function () {});', expected: 'FunctionExpression' },
    { source: 'use(() => {});', expected: 'ArrowFunctionExpression' },
    { source: 'let handler = () => {}; use(handler);', expected: undefined },
    { source: 'use(missing);', expected: undefined },
    { source: 'use(object.handler);', expected: undefined },
    { source: 'const handler = () => {}; { const handler = other; use(handler); }', expected: undefined },
    { source: 'const handler = () => {}; function forward(handler) { use(handler); }', expected: undefined },
    { source: 'function handler(handler) { use(handler); }', expected: undefined },
  ] as const)('should resolve the callback in $source', ({ source, expected }) => {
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

describe('sharesFunctionContext', () => {
  it.each([
    { source: 'function () { marker; }', expected: true },
    { source: 'function () { use(() => marker); }', expected: true },
    { source: 'function () { use(function () { marker; }); }', expected: false },
    { source: 'function () { use({ method() { marker; } }); }', expected: false },
    { source: 'function () { use(class { method() { marker; } }); }', expected: false },
    { source: 'function () { use({ method(value = marker) {} }); }', expected: false },
    { source: 'function () { use({ [marker]() {} }); }', expected: true },
    { source: 'function () { use(class { [marker]() {} }); }', expected: true },
  ] as const)('should tell whether marker sees the context of the callback in $source', ({ source, expected }) => {
    // Arrange
    const root = j(`use(${source});`);
    const callback = root.find(j.FunctionExpression).nodes()[0];
    const marker = root.find(j.Identifier, { name: 'marker' }).paths()[0];

    // Act
    const shares = sharesFunctionContext(j, marker, callback);

    // Assert
    expect(shares).toBe(expected);
  });
});

describe('usesReceiver', () => {
  it.each([
    { expression: 'this.x', expected: true },
    { expression: 'super.method()', expected: true },
    { expression: 'x', expected: false },
    { expression: '() => this', expected: true },
    { expression: 'function () { return this; }', expected: false },
    { expression: '({ method() { return super.method(); } })', expected: false },
    { expression: '({ [this.key]() {} })', expected: true },
  ] as const)('should detect receiver use in $expression', ({ expression, expected }) => {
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
