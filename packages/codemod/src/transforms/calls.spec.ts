import { j, findCall } from './__test-helpers__/ast.js';
import { describe, expect, it, vi } from 'vitest';
import { callResultPath, callsInsideOut, planAwait } from './calls.js';

describe('planAwait', () => {
  it('should leave the tree untouched until the plan is applied', () => {
    // Arrange
    const source = "test('name', () => run());";
    const root = j(source);
    const call = findCall(root, 'run');
    const report = vi.fn();

    // Act
    const apply = planAwait(j, call, 'test.ts', report, 'Cannot await run().');

    // Assert
    expect(apply).toBeTypeOf('function');
    expect(root.toSource()).toBe(source);
    expect(root.find(j.ArrowFunctionExpression).nodes()[0].async).toBe(false);
    expect(report).not.toHaveBeenCalled();
  });

  it.each([
    "test('name', () => run());",
    "test('name', function () { run(); });",
    "test.each(cases)('name', (value) => run(value));",
    "test.each(cases)('name', function (value) { run(value); });",
  ])('should make the test callback async when applying the plan for %s', (source) => {
    // Arrange
    const root = j(source);
    const call = findCall(root, 'run');
    const callback = root.find(j.Function).nodes()[0];
    const body = callback.body;
    const report = vi.fn();
    const apply = planAwait(j, call, 'test.ts', report, 'Cannot await run().');

    // Act
    const awaited = apply!();

    // Assert
    expect(callback.async).toBe(true);
    expect(callback.body).toBe(body);
    expect(awaited.type).toBe('AwaitExpression');
    expect(awaited.argument).toBe(call.node);
    expect(report).not.toHaveBeenCalled();
  });

  it.each([
    { filename: 'module.mts', source: 'run();' },
    { filename: 'module.js', source: '{ run(); }' },
    { filename: 'module.cjs', source: 'async function f() { run(); }' },
    { filename: 'module.cts', source: 'const f = async () => run();' },
    { filename: 'module.ts', source: 'class C { async method() { run(); } }' },
    { filename: 'module.ts', source: 'use(async (): Promise<void> => { run(); });' },
  ])('should await a call in an existing async context in $filename containing $source', ({ filename, source }) => {
    // Arrange
    const root = j(source);
    const call = findCall(root, 'run');
    const report = vi.fn();

    // Act
    const awaited = planAwait(j, call, filename, report, 'Cannot await run().')!();

    // Assert
    expect(awaited.type).toBe('AwaitExpression');
    expect(awaited.argument).toBe(call.node);
    expect(root.toSource()).toBe(source);
    expect(report).not.toHaveBeenCalled();
  });

  it.each([
    { filename: 'module.cjs', source: 'run();' },
    { filename: 'module.cts', source: 'run();' },
    { filename: 'module.ts', source: 'function f() { run(); }' },
    { filename: 'module.ts', source: 'async function f(arg = run()) {}' },
    { filename: 'module.ts', source: 'async function f() { function inner() { run(); } }' },
    { filename: 'module.ts', source: 'class C { value = run(); }' },
    { filename: 'module.ts', source: 'class C { static { run(); } }' },
    { filename: 'module.ts', source: 'namespace N { run(); }' },
  ])(
    'should report the call without editing an unsupported context in $filename containing $source',
    ({ filename, source }) => {
      // Arrange
      const root = j(source);
      const call = findCall(root, 'run');
      const report = vi.fn();
      const message = 'Cannot await run().';

      // Act
      const apply = planAwait(j, call, filename, report, message);

      // Assert
      expect(apply).toBeUndefined();
      expect(report.mock.calls).toEqual([[call.node, message]]);
      expect(root.toSource()).toBe(source);
    },
  );

  it.each([
    "use('not a test', () => run());",
    "test('done callback', (done) => run());",
    "test.skipIf(condition)('done callback', (done) => run());",
    "test('typed callback', (): void => { run(); });",
    "test('generator callback', function* () { run(); });",
    "test(() => run(), 'wrong argument');",
    "function f(test) { test('local test', () => run()); }",
  ])('should report the call without editing a synchronous callback that cannot be made async in %s', (source) => {
    // Arrange
    const root = j(source);
    const call = findCall(root, 'run');
    const report = vi.fn();
    const message = 'Cannot await run().';

    // Act
    const apply = planAwait(j, call, 'test.ts', report, message);

    // Assert
    expect(apply).toBeUndefined();
    expect(report.mock.calls).toEqual([[call.node, message]]);
    expect(root.toSource()).toBe(source);
  });
});

describe('callsInsideOut', () => {
  it('should keep nested paths usable while replacing calls', () => {
    // Arrange
    const root = j('outer(inner());');
    const visited: string[] = [];

    // Act
    for (const path of callsInsideOut(j, root)) {
      visited.push(j(path).toSource());
      path.replace(j.callExpression(j.identifier('wrapped'), path.node.arguments));
    }

    // Assert
    expect(visited).toEqual(['inner()', 'outer(wrapped())']);
    expect(root.toSource()).toBe('wrapped(wrapped());');
  });
});

describe('callResultPath', () => {
  it.each([
    { source: 'run();', awaited: false },
    { source: 'await run();', awaited: true },
  ] as const)('should select the result of $source', ({ source, awaited }) => {
    // Arrange
    const call = findCall(j(source));
    const expected = awaited ? call.parent : call;

    // Act
    const result = callResultPath(j, call);

    // Assert
    expect(result).toBe(expected);
  });
});
