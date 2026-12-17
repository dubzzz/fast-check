import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { SubarrayArbitrary } from './SubarrayArbitrary.js';

import {
  assertProduceSameValueGivenSameSeed,
  assertProduceCorrectValues,
  assertProduceValuesShrinkableWithoutContext,
  assertShrinkProducesSameValueWithoutInitialContext,
  assertShrinkProducesStrictlySmallerValue,
} from '../__test-helpers__/ArbitraryAssertions.js';

describe('SubarrayArbitrary', () => {
  describe('constructor', () => {
    it('should raise an error whenever minLength is below zero', async () => {
      await fc.assert(
        fc.property(
          fc.array(fc.integer()),
          fc.nat(),
          fc.nat(),
          fc.boolean(),
          (originalArray, minLengthSeed, maxLengthSeed, isOrdered) => {
            // Arrange
            const minLength = -minLengthSeed - 1;
            const maxLength = maxLengthSeed % (originalArray.length + 1);

            // Act / Assert
            expect(() => {
              new SubarrayArbitrary(originalArray, isOrdered, minLength, maxLength);
            }).toThrowError(/minimal length to be between 0/);
          },
        ),
      );
    });

    it('should raise an error whenever minLength is greater than array size', async () => {
      await fc.assert(
        fc.property(
          fc.array(fc.integer()),
          fc.nat(),
          fc.nat(),
          fc.boolean(),
          (originalArray, minLengthOffsetToLength, maxLengthSeed, isOrdered) => {
            // Arrange
            const minLength = originalArray.length + minLengthOffsetToLength + 1;
            const maxLength = maxLengthSeed % (originalArray.length + 1);

            // Act / Assert
            expect(() => {
              new SubarrayArbitrary(originalArray, isOrdered, minLength, maxLength);
            }).toThrowError(/minimal length to be between 0/);
          },
        ),
      );
    });

    it('should raise an error whenever maxLength is below zero', async () => {
      await fc.assert(
        fc.property(
          fc.array(fc.integer()),
          fc.nat(),
          fc.nat(),
          fc.boolean(),
          (originalArray, maxLengthSeed, minLengthSeed, isOrdered) => {
            // Arrange
            const minLength = minLengthSeed % (originalArray.length + 1);
            const maxLength = -maxLengthSeed - 1;

            // Act / Assert
            expect(() => {
              new SubarrayArbitrary(originalArray, isOrdered, minLength, maxLength);
            }).toThrowError(/maximal length to be between 0/);
          },
        ),
      );
    });

    it('should raise an error whenever maxLength is greater than array size', async () => {
      await fc.assert(
        fc.property(
          fc.array(fc.integer()),
          fc.nat(),
          fc.nat(),
          fc.boolean(),
          (originalArray, maxLengthOffsetToLength, minLengthSeed, isOrdered) => {
            // Arrange
            const minLength = minLengthSeed % (originalArray.length + 1);
            const maxLength = originalArray.length + maxLengthOffsetToLength + 1;

            // Act / Assert
            expect(() => {
              new SubarrayArbitrary(originalArray, isOrdered, minLength, maxLength);
            }).toThrowError(/maximal length to be between 0/);
          },
        ),
      );
    });

    it('should raise an error whenever minLength is greater than maxLength', async () => {
      await fc.assert(
        fc.property(
          fc
            .tuple(fc.nat(100), fc.nat(100))
            .map(([a, b]) => (a < b ? [a, b] : [b, a]))
            .filter(([a, b]) => a !== b),
          fc.nat(100),
          fc.boolean(),
          (minMax, offset, isOrdered) => {
            // Arrange
            const [maxLength, minLength] = minMax;
            const originalArray = [...Array(minMax[1] + offset)].map((_) => 0);

            // Act / Assert
            expect(() => {
              new SubarrayArbitrary(originalArray, isOrdered, minLength, maxLength);
            }).toThrowError(/minimal length to be inferior or equal to the maximal length/);
          },
        ),
      );
    });

    it('should accept any valid combination of inputs', async () => {
      await fc.assert(
        fc.property(
          fc
            .tuple(fc.nat(100), fc.nat(100))
            .map(([a, b]) => (a < b ? [a, b] : [b, a]))
            .filter(([a, b]) => a !== b),
          fc.nat(100),
          fc.boolean(),
          (minMax, offset, isOrdered) => {
            // Arrange
            const [minLength, maxLength] = minMax;
            const originalArray = [...Array(minMax[1] + offset)].map((_) => 0);

            // Act / Assert
            expect(() => {
              new SubarrayArbitrary(originalArray, isOrdered, minLength, maxLength);
            }).not.toThrow();
          },
        ),
      );
    });
  });

  describe('shrink', () => {
    it('should resume at the position of the last accepted removal and wrap around', () => {
      // Arrange
      const originalArray = [0, 1, 2, 3, 4, 5, 6, 7];
      const arb = new SubarrayArbitrary(originalArray, true, 0, originalArray.length);
      // [0,1,2] passed, then [0,1,2,5,6,7] failed: the removal of 3 and 4 got accepted
      const accepted = arb.shrink(originalArray, undefined).find((v) => isSameArray(v.value, [0, 1, 2, 5, 6, 7]))!;

      // Act
      const shrinks = [...arb.shrink(accepted.value, accepted.context)].map((v) => v.value);

      // Assert
      expect(shrinks).toEqual([
        // removals at position 3 smaller than the one giving [0,1,2], which passed
        [0, 1, 2, 6, 7],
        // removals at positions 4 and 5
        [0, 1, 2, 5],
        [0, 1, 2, 5, 7],
        [0, 1, 2, 5, 6],
        // removals at positions 0, 1 and 2
        [],
        [5, 6, 7],
        [1, 2, 5, 6, 7],
        [0],
        [0, 5, 6, 7],
        [0, 2, 5, 6, 7],
        [0, 1],
        [0, 1, 6, 7],
        [0, 1, 5, 6, 7],
        // postponed removals at position 3, including [0,1,2] which already passed
        [0, 1, 2],
      ]);
    });

    it('should resume at the position of the last accepted removal and keep the last minLength items', () => {
      // Arrange
      const originalArray = [0, 1, 2, 3, 4, 5];
      const arb = new SubarrayArbitrary(originalArray, true, 2, originalArray.length);
      // [0,4,5] passed, then [0,2,3,4,5] failed: the removal of 1 got accepted
      const accepted = arb.shrink(originalArray, undefined).find((v) => isSameArray(v.value, [0, 2, 3, 4, 5]))!;

      // Act
      const shrinks = [...arb.shrink(accepted.value, accepted.context)].map((v) => v.value);

      // Assert
      expect(shrinks).toEqual([
        [0, 3, 4, 5],
        [0, 2, 4, 5],
        [4, 5],
        [2, 3, 4, 5],
        [0, 4, 5],
      ]);
    });

    it('should propose the same removals whatever the context', async () => {
      await fc.assert(
        fc.property(
          fc.array(fc.integer(), { maxLength: 12 }),
          fc.nat(),
          fc.boolean(),
          fc.array(fc.nat()),
          (originalArray, minLengthSeed, isOrdered, path) => {
            // Arrange
            const minLength = minLengthSeed % (originalArray.length + 1);
            const arb = new SubarrayArbitrary(originalArray, isOrdered, minLength, originalArray.length);
            let shrinks = [...arb.shrink(originalArray, undefined)];

            for (const index of path) {
              if (shrinks.length === 0) {
                return;
              }
              const accepted = shrinks[index % shrinks.length];

              // Act
              shrinks = [...arb.shrink(accepted.value, accepted.context)];

              // Assert
              const shrinksWithoutContext = [...arb.shrink(accepted.value, undefined)];
              expect(sortedArrays(shrinks.map((v) => v.value))).toEqual(
                sortedArrays(shrinksWithoutContext.map((v) => v.value)),
              );
            }
          },
        ),
      );
    });
  });
});

describe('SubarrayArbitrary (integration)', () => {
  type Extra = {
    data: number[];
    isOrdered: boolean;
    minLength: number;
    maxLength: number;
  };
  const extraParameters: fc.Arbitrary<Extra> = fc
    .record({
      data: fc.array(fc.integer()),
      isOrdered: fc.boolean(),
      lengthA: fc.nat(),
      lengthB: fc.nat(),
    })
    .map((ct) => {
      const rescaledLengthA = ct.lengthA % (ct.data.length + 1);
      const rescaledLengthB = ct.lengthB % (ct.data.length + 1);
      return {
        data: ct.data,
        isOrdered: ct.isOrdered,
        minLength: Math.min(rescaledLengthA, rescaledLengthB),
        maxLength: Math.max(rescaledLengthA, rescaledLengthB),
      };
    });

  const isCorrect = (arr: number[], ct: Extra) => {
    expect(arr.length).toBeGreaterThanOrEqual(ct.minLength);
    expect(arr.length).toBeLessThanOrEqual(ct.maxLength);
    if (ct.isOrdered) expect(isOrderedSubarray(ct.data, arr)).toBe(true);
    else expect(isSubarray(ct.data, arr)).toBe(true);
  };

  const SubarrayArbitraryBuilder = (extra: Extra) =>
    new SubarrayArbitrary(extra.data, extra.isOrdered, extra.minLength, extra.maxLength);

  it('should produce the same values given the same seed', async () => {
    await assertProduceSameValueGivenSameSeed(SubarrayArbitraryBuilder, { extraParameters });
  });

  it('should only produce correct values', async () => {
    await assertProduceCorrectValues(SubarrayArbitraryBuilder, isCorrect, { extraParameters });
  });

  it('should produce values seen as shrinkable without any context', async () => {
    await assertProduceValuesShrinkableWithoutContext(SubarrayArbitraryBuilder, { extraParameters });
  });

  it('should be able to shrink to the same values without initial context', async () => {
    await assertShrinkProducesSameValueWithoutInitialContext(SubarrayArbitraryBuilder, { extraParameters });
  });

  it('should preserve strictly smaller ordering in shrink', async () => {
    await assertShrinkProducesStrictlySmallerValue(SubarrayArbitraryBuilder, isStrictlySmallerValue, {
      extraParameters,
    });
  });
});

// Helpers

function isOrderedSubarray(originalArray: number[], subarray: number[]): boolean {
  let idxOriginal = 0;
  for (let idx = 0; idx !== subarray.length; ++idx) {
    while (originalArray[idxOriginal] !== subarray[idx]) {
      ++idxOriginal;
      if (idxOriginal >= originalArray.length) return false;
    }
    ++idxOriginal;
  }
  return true;
}

function isSubarray(originalArray: number[], subarray: number[]): boolean {
  return isOrderedSubarray(
    [...originalArray].sort((a, b) => a - b),
    [...subarray].sort((a, b) => a - b),
  );
}

function isStrictlySmallerValue(current: number[], prev: number[]): boolean {
  return isOrderedSubarray(prev, current);
}

function isSameArray(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function sortedArrays(arrays: number[][]): string[] {
  return arrays.map((a) => JSON.stringify(a)).sort();
}
