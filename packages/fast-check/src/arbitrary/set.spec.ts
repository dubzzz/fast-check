import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import type { SetConstraints } from './set.js';
import { set } from './set.js';
import { nat } from './nat.js';
import { constantFrom } from './constantFrom.js';
import { uniqueArray } from './uniqueArray.js';
import { arrayToSetMapper, arrayToSetUnmapper } from './_internals/mappers/ArrayToSet.js';

import {
  assertGenerateEquivalentTo,
  assertProduceCorrectValues,
  assertProduceSameValueGivenSameSeed,
  assertProduceValuesShrinkableWithoutContext,
  assertShrinkProducesSameValueWithoutInitialContext,
} from './__test-helpers__/ArbitraryAssertions.js';

describe('set (integration)', () => {
  type Extra = SetConstraints;
  const extraParameters: fc.Arbitrary<Extra> = fc
    .tuple(fc.nat({ max: 5 }), fc.nat({ max: 30 }), fc.boolean(), fc.boolean())
    .map(([min, gap, withMin, withMax]) => ({
      minLength: withMin ? min : undefined,
      maxLength: withMax ? min + gap : undefined,
    }));

  const isCorrect = (value: Set<number>, extra: Extra) => {
    expect(value).toBeInstanceOf(Set);
    if (extra.minLength !== undefined) {
      expect(value.size).toBeGreaterThanOrEqual(extra.minLength);
    }
    if (extra.maxLength !== undefined) {
      expect(value.size).toBeLessThanOrEqual(extra.maxLength);
    }
    for (const v of value) {
      expect(typeof v).toBe('number');
    }
  };

  const setBuilder = (extra: Extra) => set(nat(10000), extra);

  it('should produce the same values given the same seed', async () => {
    await assertProduceSameValueGivenSameSeed(setBuilder, { extraParameters });
  });

  it('should only produce correct values', async () => {
    await assertProduceCorrectValues(setBuilder, isCorrect, { extraParameters });
  });

  it('should produce values seen as shrinkable without any context', async () => {
    await assertProduceValuesShrinkableWithoutContext(setBuilder, { extraParameters });
  });

  it('should be able to shrink to the same values without initial context', async () => {
    await assertShrinkProducesSameValueWithoutInitialContext(setBuilder, { extraParameters });
  });

  it('should handle special numeric values correctly (NaN, -0, +0)', async () => {
    await assertProduceCorrectValues(
      () => set(constantFrom(-0, 0, Number.NaN, 1, 2)),
      (s) => {
        // In SameValueZero, -0 and +0 are considered equal, so we shouldn't have both
        const zeroCount = Array.from(s).filter((v) => v === 0).length; // "===" includes 0 and -0
        return zeroCount <= 1;
      },
    );
  });

  it('should generate the same values as uniqueArray relying on SameValueZero', async () => {
    // -0, 0 and NaN are the values for which comparators differ
    const arb = constantFrom(-0, 0, Number.NaN, 1, 2, 3, 4, 5);
    await assertGenerateEquivalentTo(
      (extra: Extra) => set(arb, extra),
      (extra: Extra) =>
        uniqueArray(arb, { ...extra, comparator: 'SameValueZero' }).map(arrayToSetMapper, arrayToSetUnmapper),
      { extraParameters, isEqualContext: (c1, c2) => expect(c1).toEqual(c2) },
    );
  });
});
