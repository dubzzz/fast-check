import { describe, expect, it, vi } from 'vitest';
import * as fc from 'fast-check';
import { xoroshiro128plus } from 'pure-rand/generator/xoroshiro128plus';
import { fastCheckRandomAdapter, registerFastCheckRandomAdapter } from '../src/internals/RandomAdapter.js';

/**
 * Build a fake random source of Vitest, seeded by the provided seed
 */
function fakeRandomSource(seed: number): { uint32: () => number; numReads: () => number } {
  const rng = xoroshiro128plus(seed);
  let numReads = 0;
  return {
    uint32: () => {
      ++numReads;
      return rng.next() >>> 0;
    },
    numReads: () => numReads,
  };
}

const seedArb = fc.integer();

describe('fastCheckRandomAdapter', () => {
  describe('test', () => {
    it.each([fc.nat(), fc.array(fc.string()), fc.constant(1).map((v) => v + 1), fc.record({ a: fc.boolean() })])(
      'should accept arbitraries (%#)',
      (arbitrary) => {
        expect(fastCheckRandomAdapter.test(arbitrary)).toBe(true);
      },
    );

    it.each([undefined, null, 1, 'a', {}, () => {}, { generate: () => {}, shrink: () => {} }])(
      'should reject %s',
      (value) => {
        expect(fastCheckRandomAdapter.test(value)).toBe(false);
      },
    );
  });

  describe('generate', () => {
    it('should generate the same value given the same random source', async () => {
      await fc.assert(
        fc.property(seedArb, (seed) => {
          const arbitrary = fc.array(fc.record({ id: fc.uuid(), tags: fc.array(fc.string()) }));
          const first = fastCheckRandomAdapter.generate(arbitrary, fakeRandomSource(seed));
          const second = fastCheckRandomAdapter.generate(arbitrary, fakeRandomSource(seed));
          expect(second.value).toEqual(first.value);
        }),
      );
    });

    it('should generate values of the arbitrary', async () => {
      await fc.assert(
        fc.property(seedArb, (seed) => {
          const value = fastCheckRandomAdapter.generate(
            fc.integer({ min: -10, max: 10 }),
            fakeRandomSource(seed),
          ).value;
          expect(Number.isInteger(value)).toBe(true);
          expect(value).toBeGreaterThanOrEqual(-10);
          expect(value).toBeLessThanOrEqual(10);
        }),
      );
    });

    it('should give clones of the random generator the same values as the original', async () => {
      await fc.assert(
        fc.property(seedArb, (seed) => {
          const [first, ...others] = fastCheckRandomAdapter.generate(
            fc.clone(fc.array(fc.nat()), 3),
            fakeRandomSource(seed),
          ).value as number[][];
          for (const other of others) {
            expect(other).toEqual(first);
          }
        }),
      );
    });

    it('should not read from the random source when drawing values lazily after generate', async () => {
      await fc.assert(
        fc.property(seedArb, (seed) => {
          const source = fakeRandomSource(seed);
          const g = fastCheckRandomAdapter.generate(fc.gen(), source).value as fc.GeneratorValue;
          const numReadsAfterGenerate = source.numReads();
          g(fc.array, fc.nat());
          g(fc.string);
          expect(source.numReads()).toBe(numReadsAfterGenerate);
        }),
      );
    });

    it('should draw the same values lazily given the same random source', async () => {
      await fc.assert(
        fc.property(seedArb, (seed) => {
          const drawLazily = () => {
            const g = fastCheckRandomAdapter.generate(fc.gen(), fakeRandomSource(seed)).value as fc.GeneratorValue;
            return [g(fc.array, fc.nat()), g(fc.string)];
          };
          expect(drawLazily()).toEqual(drawLazily());
        }),
      );
    });

    it('should hand over fresh clones of cloneable values on each access', () => {
      const generated = fastCheckRandomAdapter.generate(fc.context(), fakeRandomSource(0));
      const first = generated.value as fc.ContextValue;
      first.log('altered by a previous run');
      const second = generated.value as fc.ContextValue;
      expect(second).not.toBe(first);
      expect(second.size()).toBe(0);
    });
  });

  describe('shrink', () => {
    it('should not read from the random source', async () => {
      await fc.assert(
        fc.property(seedArb, (seed) => {
          // Arrange
          // Shrinking n towards 0 produces longer arrays, requiring more values than the ones read by generate
          const arbitrary = fc
            .integer({ min: 0, max: 100 })
            .chain((n) => fc.array(fc.nat(), { minLength: 100 - n, maxLength: 100 - n }));
          const source = fakeRandomSource(seed);
          const generated = fastCheckRandomAdapter.generate(arbitrary, source);
          const numReadsAfterGenerate = source.numReads();

          // Act
          let numCandidates = 0;
          for (const candidate of fastCheckRandomAdapter.shrink(arbitrary, generated.value, generated.context)) {
            void candidate.value;
            if (++numCandidates >= 100) break;
          }

          // Assert
          expect(source.numReads()).toBe(numReadsAfterGenerate);
        }),
      );
    });

    it('should shrink towards the minimal failing value', async () => {
      await fc.assert(
        fc.property(seedArb, (seed) => {
          // Arrange
          const arbitrary = fc.array(fc.nat({ max: 100 }));
          const isFailing = (value: unknown) => (value as number[]).some((n) => n >= 10);
          let current = fastCheckRandomAdapter.generate(arbitrary, fakeRandomSource(seed));
          fc.pre(isFailing(current.value));

          // Act
          // Greedy shrinker: always move to the first failing candidate
          let moved = true;
          while (moved) {
            moved = false;
            for (const candidate of fastCheckRandomAdapter.shrink(arbitrary, current.value, current.context)) {
              if (isFailing(candidate.value)) {
                current = candidate;
                moved = true;
                break;
              }
            }
          }

          // Assert
          expect(current.value).toEqual([10]);
        }),
      );
    });
  });
});

describe('registerFastCheckRandomAdapter', () => {
  it('should register the adapter when Vitest supports random adapters', () => {
    const addRandomAdapter = vi.fn();
    registerFastCheckRandomAdapter({ addRandomAdapter });
    expect(addRandomAdapter).toHaveBeenCalledTimes(1);
    expect(addRandomAdapter).toHaveBeenCalledWith(fastCheckRandomAdapter);
  });

  it('should not do anything when Vitest does not support random adapters', () => {
    expect(() => registerFastCheckRandomAdapter({})).not.toThrow();
  });
});
