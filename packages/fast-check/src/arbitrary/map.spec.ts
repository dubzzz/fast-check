import { describe, it, expect } from 'vitest';
import { nil } from '../utils/iterator.js';
import * as fc from 'fast-check';
import type { MapConstraints } from './map.js';
import { map } from './map.js';
import { constantFrom } from './constantFrom.js';
import { nat } from './nat.js';
import { tuple } from './tuple.js';
import { uniqueArray } from './uniqueArray.js';
import { arrayToMapMapper, arrayToMapUnmapper } from './_internals/mappers/ArrayToMap.js';

import { Arbitrary } from '../check/arbitrary/definition/Arbitrary.js';
import { Value } from '../check/arbitrary/definition/Value.js';
import type { Random } from '../random/generator/Random.js';
import {
  assertGenerateEquivalentTo,
  assertProduceSameValueGivenSameSeed,
  assertProduceCorrectValues,
  assertProduceValuesShrinkableWithoutContext,
} from './__test-helpers__/ArbitraryAssertions.js';

describe('map (integration)', () => {
  type Extra = { keys: unknown[]; values: unknown[]; constraints?: MapConstraints };
  const extraParameters: fc.Arbitrary<Extra> = fc.record(
    {
      keys: fc.uniqueArray(fc.anything(), {
        // Enough keys to respect constraints.
        minLength: 35,
        // Keys equal in terms of SameValueZero will be merged together in a Map.
        comparator: 'SameValueZero',
      }),
      values: fc.uniqueArray(fc.anything(), { minLength: 1 }),
      constraints: fc
        .tuple(fc.nat({ max: 5 }), fc.nat({ max: 30 }), fc.boolean(), fc.boolean())
        .map(([min, gap, withMin, withMax]) => ({
          minKeys: withMin ? min : undefined,
          maxKeys: withMax ? min + gap : undefined,
        })),
    },
    { requiredKeys: ['keys', 'values'] },
  );

  const isCorrect = (value: Map<unknown, unknown>, extra: Extra) => {
    // Check that all keys are from the expected set
    const extraKeysSet = new Set(extra.keys);
    for (const k of value.keys()) {
      expect(extraKeysSet.has(k)).toBe(true); // exact same key (not a copy) in terms of SameValueZero (comparator used by keys of a Map)
    }
    // Check that all values are from the expected set
    for (const v of value.values()) {
      if (Number.isNaN(v)) expect(extra.values.some((ev) => Number.isNaN(ev))).toBe(true);
      else expect(extra.values).toContain(v); // exact same value (not a copy)
    }
    if (extra.constraints !== undefined) {
      if (extra.constraints.minKeys !== undefined) {
        expect(value.size).toBeGreaterThanOrEqual(extra.constraints.minKeys);
      }
      if (extra.constraints.maxKeys !== undefined) {
        expect(value.size).toBeLessThanOrEqual(extra.constraints.maxKeys);
      }
    }
  };

  const mapBuilder = (extra: Extra) => {
    const keyArb = new FromKeysArbitrary(extra.keys);
    const valueArb = new FromValuesArbitrary(extra.values);
    const constraints = extra.constraints;
    return map(keyArb, valueArb, constraints);
  };

  it('should produce the same values given the same seed', async () => {
    await assertProduceSameValueGivenSameSeed(mapBuilder, { extraParameters });
  });

  it('should only produce correct values', async () => {
    await assertProduceCorrectValues(mapBuilder, isCorrect, { extraParameters });
  });

  it('should produce values seen as shrinkable without any context (if underlyings do)', async () => {
    await assertProduceValuesShrinkableWithoutContext(mapBuilder, { extraParameters });
  });

  it('should generate the same values as uniqueArray relying on SameValueZero for keys', async () => {
    // -0, 0 and NaN are the keys for which comparators differ
    const keyArb = constantFrom(-0, 0, Number.NaN, 1, 2, 3, 4, 5);
    const valueArb = nat();
    await assertGenerateEquivalentTo(
      (extra: Extra) => map(keyArb, valueArb, extra.constraints),
      (extra: Extra) =>
        uniqueArray(tuple(keyArb, valueArb), {
          minLength: extra.constraints?.minKeys,
          maxLength: extra.constraints?.maxKeys,
          selector: (entry) => entry[0],
          comparator: 'SameValueZero',
        }).map(arrayToMapMapper, arrayToMapUnmapper),
      { extraParameters, isEqualContext: (c1, c2) => expect(c1).toEqual(c2) },
    );
  });
});

// Helpers

class FromKeysArbitrary<K> extends Arbitrary<K> {
  readonly sourceAsSet: Set<K>;
  constructor(readonly source: K[]) {
    super();
    this.sourceAsSet = new Set(source);
  }
  generate(mrng: Random, _biasFactor: number): Value<K> {
    const index = mrng.nextInt(0, this.source.length - 1);
    return new Value(this.source[index], undefined);
  }
  canShrinkWithoutContext(value: unknown): value is K {
    return this.sourceAsSet.has(value as K);
  }
  shrink(_value: K, _context?: unknown): IteratorObject<Value<K>> {
    return nil;
  }
}

class FromValuesArbitrary<V> extends Arbitrary<V> {
  constructor(readonly source: V[]) {
    super();
  }
  generate(mrng: Random, _biasFactor: number): Value<V> {
    const index = mrng.nextInt(0, this.source.length - 1);
    return new Value(this.source[index], undefined);
  }
  canShrinkWithoutContext(value: unknown): value is V {
    return this.source.some((v) => Object.is(v, value));
  }
  shrink(_value: V, _context?: unknown): IteratorObject<Value<V>> {
    return nil;
  }
}
