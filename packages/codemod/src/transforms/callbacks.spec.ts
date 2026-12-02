import { j, findCall } from './__test-helpers__/ast.js';
import { describe, expect, it } from 'vitest';
import { callbackStatements, resolveCallback, usesReceiver, usesFunctionContext } from './callbacks.js';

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

describe('usesReceiver', () => {
  it.each([
    { expression: 'this.x', expected: true },
    { expression: 'super.method()', expected: true },
    { expression: 'x', expected: false },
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

describe('usesFunctionContext', () => {
  it.each([
    { source: 'function () { use(this); }', expected: true },
    { source: 'function () { use(arguments); }', expected: true },
    { source: 'function () { use(() => arguments); }', expected: true },
    { source: 'function () { use(() => this); }', expected: true },
    { source: '() => value', expected: false },
  ])('should detect context belonging to $source', ({ source, expected }) => {
    // Arrange
    const callback = findCall(j(`use(${source});`), 'use').node.arguments[0];
    if (!j.Function.check(callback)) throw new Error('Missing callback');

    // Act
    const usesContext = usesFunctionContext(j, callback);

    // Assert
    expect(usesContext).toBe(expected);
  });
});
