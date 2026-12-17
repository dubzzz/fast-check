import { describe, it, expect } from 'vitest';
import * as fc from '../src/fast-check.js';
import { seed } from './seed.js';
import { assertAndGetRunDetails } from './__test-helpers__/AssertAndGetRunDetails.js';

describe(`ShrinkCache (seed: ${seed})`, () => {
  it.each([
    { kind: 'synchronous', isAsync: false },
    { kind: 'asynchronous', isAsync: true },
  ])('should reach the same counterexample with fewer executions of $kind predicates', async ({ isAsync }) => {
    // Arrange
    const runWith = async (noShrinkCache: boolean) => {
      let numExecutions = 0;
      const predicate = (data: number[]) => {
        ++numExecutions;
        return data.length < 10;
      };
      const property = isAsync
        ? fc.property(fc.array(fc.nat()), async (data) => predicate(data))
        : fc.property(fc.array(fc.nat()), predicate);
      const out = await assertAndGetRunDetails(property, { seed, noShrinkCache });
      return { out, numExecutions };
    };

    // Act
    const withCache = await runWith(false);
    const withoutCache = await runWith(true);

    // Assert
    expect(withCache.out.failed).toBe(true);
    expect(withCache.out.counterexample).toEqual(withoutCache.out.counterexample);
    expect(withCache.out.counterexamplePath).toBe(withoutCache.out.counterexamplePath);
    expect(withCache.out.numShrinks).toBe(withoutCache.out.numShrinks);
    expect(withCache.numExecutions).toBeLessThan(withoutCache.numExecutions);
  });

  it('should not run the hooks of plugins on values it does not execute again', async () => {
    // Arrange
    const runWith = async (noShrinkCache: boolean) => {
      let numExecutions = 0;
      let numBeforeEach = 0;
      await assertAndGetRunDetails(
        fc.property(fc.array(fc.nat()), (data) => {
          ++numExecutions;
          return data.length < 10;
        }),
        { seed, noShrinkCache, plugins: [fc.beforeEach(() => void ++numBeforeEach)] },
      );
      return { numExecutions, numBeforeEach };
    };

    // Act
    const withCache = await runWith(false);
    const withoutCache = await runWith(true);

    // Assert
    expect(withCache.numBeforeEach).toBe(withCache.numExecutions);
    expect(withoutCache.numBeforeEach).toBe(withoutCache.numExecutions);
    expect(withCache.numExecutions).toBeLessThan(withoutCache.numExecutions);
  });

  it('should let plugins interrupt shrinkers producing the same value forever', async () => {
    // Arrange
    class SameShrinkForever extends fc.Arbitrary<number> {
      generate(_mrng: fc.Random): fc.Value<number> {
        return new fc.Value(1, undefined);
      }
      canShrinkWithoutContext(_value: unknown): _value is number {
        return false;
      }
      shrink(_value: number): IteratorObject<fc.Value<number>> {
        return Iterator.from({ next: () => ({ done: false, value: new fc.Value(0, undefined) }) });
      }
    }

    // Act
    const out = await assertAndGetRunDetails(
      fc.property(new SameShrinkForever(), (n) => n === 0),
      { seed, plugins: [fc.interruptAfterTimeLimit(100)] },
    );

    // Assert
    expect(out.failed).toBe(true);
    expect(out.interrupted).toBe(true);
    expect(out.counterexample).toEqual([1]);
  });

  it('should replay the reported counterexample with or without noShrinkCache', async () => {
    // Arrange
    const property = fc.property(fc.array(fc.nat()), (data) => data.length < 10);
    const out = await assertAndGetRunDetails(property, { seed });

    // Act
    const replayedWithCache = await assertAndGetRunDetails(property, { seed, path: out.counterexamplePath! });
    const replayedWithoutCache = await assertAndGetRunDetails(property, {
      seed,
      path: out.counterexamplePath!,
      noShrinkCache: true,
    });

    // Assert
    expect(replayedWithCache.counterexample).toEqual(out.counterexample);
    expect(replayedWithoutCache.counterexample).toEqual(out.counterexample);
  });
});
