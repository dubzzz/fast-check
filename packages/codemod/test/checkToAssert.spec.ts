import { describe, expect, it, vi } from 'vitest';
import { setImmediate } from 'node:timers/promises';
import { runInNewContext } from 'node:vm';
import jscodeshift from 'jscodeshift';
import transform from '../src/transforms/v5/checkToAssert.js';

type Capture = (details: unknown) => void;
type Assertion = (
  property: unknown,
  params: { plugins: (() => { onAllRunsComplete: Capture })[] },
) => void | Promise<void>;

function migratedRun(assertion: Assertion): () => unknown {
  const source = `import * as fc from 'fast-check';
function run(property) {
  return fc.check(property);
}`;
  const output = transform(
    { path: 'input.js', source },
    { j: jscodeshift, jscodeshift, report: vi.fn(), stats: vi.fn() },
  );
  const root = jscodeshift(output);
  root.find(jscodeshift.ImportDeclaration).remove();
  const run = runInNewContext(`${root.toSource()}\nrun;`, { fc: { assert: assertion } }) as (
    property: unknown,
  ) => unknown;
  return () => run({});
}

describe('checkToAssert returned calls', () => {
  it('returns details synchronously when the assertion completes synchronously', () => {
    const details = { failed: false };
    const run = migratedRun((_property, { plugins }) => {
      plugins[0]().onAllRunsComplete(details);
    });
    expect(run()).toBe(details);
  });

  it('preserves synchronous completion errors', () => {
    const failure = new Error('completion failed');
    const run = migratedRun((_property, { plugins }) => {
      plugins[0]().onAllRunsComplete({ failed: false });
      throw failure;
    });
    expect(run).toThrow(failure);
  });

  it.each([false, true])(
    'waits for assertion completion when synchronous capture is %s',
    async (synchronousCapture) => {
      const details = { failed: false };
      const completion = Promise.withResolvers<void>();
      let capture!: Capture;
      const run = migratedRun((_property, { plugins }) => {
        capture = plugins[0]().onAllRunsComplete;
        if (synchronousCapture) capture(details);
        return completion.promise;
      });
      const settled = vi.fn();
      const returned = Promise.resolve(run());
      void returned.then(settled);
      if (!synchronousCapture) capture(details);
      try {
        await setImmediate();
        expect(settled).not.toHaveBeenCalled();
      } finally {
        completion.resolve();
      }
      expect(await returned).toBe(details);
    },
  );

  it.each([false, true])('forwards assertion rejection when details were captured: %s', async (captured) => {
    const failure = new Error('completion failed');
    const completion = Promise.withResolvers<void>();
    // Keep a discarded assertion promise from becoming an unhandled rejection when testing a regression.
    void completion.promise.catch(() => {});
    let capture!: Capture;
    const run = migratedRun((_property, { plugins }) => {
      capture = plugins[0]().onAllRunsComplete;
      return completion.promise;
    });
    const fulfilled = vi.fn();
    const rejected = vi.fn();
    void Promise.resolve(run()).then(fulfilled, rejected);
    if (captured) capture({ failed: false });
    completion.reject(failure);
    await setImmediate();
    expect(fulfilled).not.toHaveBeenCalled();
    expect(rejected).toHaveBeenCalledTimes(1);
    expect(rejected).toHaveBeenCalledWith(failure);
  });
});
