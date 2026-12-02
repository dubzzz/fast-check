import jscodeshift from 'jscodeshift';
import { describe, expect, it, vi } from 'vitest';
import { callResultPath, callsInsideOut, planAwait } from './calls.js';

const j = jscodeshift.withParser('ts');

describe('planAwait', () => {
  it('should leave the tree untouched until the plan is applied', () => {
    // Arrange
    const source = "test('name', () => run());";
    const root = j(source);
    const call = root.find(j.CallExpression, { callee: { name: 'run' } }).paths()[0];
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
  ])('should make the callback async when applying the plan for %s', (source) => {
    // Arrange
    const root = j(source);
    const call = root.find(j.CallExpression, { callee: { name: 'run' } }).paths()[0];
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
    ['module.mts', 'run();'],
    ['module.js', '{ run(); }'],
    ['module.cjs', 'async function f() { run(); }'],
    ['module.cts', 'const f = async () => run();'],
    ['module.ts', 'class C { async method() { run(); } }'],
    ['module.ts', "test('name', async (): Promise<void> => { run(); });"],
  ])('should await a call in an existing async context in %s containing %s', (filename, source) => {
    // Arrange
    const root = j(source);
    const call = root.find(j.CallExpression, { callee: { name: 'run' } }).paths()[0];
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
    ['module.cjs', 'run();'],
    ['module.cts', 'run();'],
    ['module.ts', 'function f() { run(); }'],
    ['module.ts', 'async function f(arg = run()) {}'],
    ['module.ts', 'async function f() { function inner() { run(); } }'],
    ['module.ts', 'class C { value = run(); }'],
    ['module.ts', 'class C { static { run(); } }'],
    ['module.ts', 'namespace N { run(); }'],
    ['module.ts', "test('done callback', (done) => run());"],
    ['module.ts', "test.skipIf(condition)('done callback', (done) => run());"],
    ['module.ts', "test('typed callback', (): void => { run(); });"],
    ['module.ts', "test('generator callback', function* () { run(); });"],
    ['module.ts', "test(() => run(), 'wrong argument');"],
    ['module.ts', "function f(test) { test('local test', () => run()); }"],
  ])('should report the call without editing an unsupported context in %s containing %s', (filename, source) => {
    // Arrange
    const root = j(source);
    const call = root.find(j.CallExpression, { callee: { name: 'run' } }).paths()[0];
    const report = vi.fn();
    const message = 'Cannot await run().';

    // Act
    const apply = planAwait(j, call, filename, report, message);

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
    ['run();', false],
    ['await run();', true],
  ] as const)('should select the result of %s', (source, awaited) => {
    // Arrange
    const call = j(source).find(j.CallExpression).paths()[0];
    const expected = awaited ? call.parent : call;

    // Act
    const result = callResultPath(j, call);

    // Assert
    expect(result).toBe(expected);
  });
});
