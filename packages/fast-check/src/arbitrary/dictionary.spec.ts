import { describe, it, expect } from 'vitest';
import { nil } from '../utils/iterator.js';
import * as fc from 'fast-check';
import type { DictionaryConstraints } from './dictionary.js';
import { dictionary } from './dictionary.js';
import { boolean } from './boolean.js';
import { constant } from './constant.js';
import { constantFrom } from './constantFrom.js';
import { nat } from './nat.js';
import { tuple } from './tuple.js';
import { uniqueArray } from './uniqueArray.js';
import {
  keyValuePairsToObjectMapper,
  keyValuePairsToObjectUnmapper,
} from './_internals/mappers/KeyValuePairsToObject.js';

import { Arbitrary } from '../check/arbitrary/definition/Arbitrary.js';
import { Value } from '../check/arbitrary/definition/Value.js';
import type { Random } from '../random/generator/Random.js';
import {
  assertGenerateEquivalentTo,
  assertProduceSameValueGivenSameSeed,
  assertProduceCorrectValues,
  assertProduceValuesShrinkableWithoutContext,
} from './__test-helpers__/ArbitraryAssertions.js';

describe('dictionary (integration)', () => {
  type Extra = { keys: PropertyKey[]; values: unknown[]; constraints?: DictionaryConstraints };
  const extraParameters: fc.Arbitrary<Extra> = fc.record(
    {
      keys: fc.uniqueArray(fc.oneof(fc.string(), fc.nat(), fc.string().map(Symbol)), {
        // Enough keys to respect constraints.
        minLength: 35,
        // Numbers will become strings when used in an object.
        selector: (key) => (typeof key === 'number' ? String(key) : key),
      }),
      values: fc.uniqueArray(fc.anything(), { minLength: 1 }),
      constraints: fc
        .tuple(
          fc.nat({ max: 5 }),
          fc.nat({ max: 30 }),
          fc.boolean(),
          fc.boolean(),
          fc.option(fc.boolean(), { nil: undefined }),
        )
        .map(([min, gap, withMin, withMax, noNullPrototype]) => ({
          minKeys: withMin ? min : undefined,
          maxKeys: withMax ? min + gap : undefined,
          noNullPrototype,
        })),
    },
    { requiredKeys: ['keys', 'values'] },
  );

  const isCorrect = (value: Record<PropertyKey, unknown>, extra: Extra) => {
    if (extra.constraints !== undefined && extra.constraints.noNullPrototype) {
      expect(Object.getPrototypeOf(value)).toBe(Object.prototype);
    }
    const extraKeys = extra.keys.map((key) =>
      // Numbers will become strings when used in an object.
      typeof key === 'number' ? String(key) : key,
    );
    const keys = Reflect.ownKeys(value);
    for (const k of keys) {
      expect(extraKeys).toContain(k);
    }
    const values = keys.map((key) => Reflect.get(value, key));
    for (const v of values) {
      if (Number.isNaN(v)) expect(extra.values.includes(v)).toBe(true);
      else expect(extra.values).toContain(v); // exact same value (not a copy)
    }
    if (extra.constraints !== undefined) {
      if (extra.constraints.minKeys !== undefined) {
        expect(keys.length).toBeGreaterThanOrEqual(extra.constraints.minKeys);
      }
      if (extra.constraints.maxKeys !== undefined) {
        expect(keys.length).toBeLessThanOrEqual(extra.constraints.maxKeys);
      }
    }
  };

  const dictionaryBuilder = (extra: Extra) => {
    const keyArb = new FromKeysArbitrary(extra.keys);
    const valueArb = new FromValuesArbitrary(extra.values);
    const constraints = extra.constraints;
    return dictionary(keyArb, valueArb, constraints);
  };

  it('should produce the same values given the same seed', async () => {
    await assertProduceSameValueGivenSameSeed(dictionaryBuilder, { extraParameters });
  });

  it('should only produce correct values', async () => {
    await assertProduceCorrectValues(dictionaryBuilder, isCorrect, { extraParameters });
  });

  it('should produce values seen as shrinkable without any context (if underlyings do)', async () => {
    await assertProduceValuesShrinkableWithoutContext(dictionaryBuilder, { extraParameters });
  });

  it('should generate the same values as uniqueArray relying on SameValue for keys', async () => {
    // -0 and 0 are the keys for which comparators differ
    const keyArb = constantFrom<PropertyKey>(-0, 0, 'a', 'b', 'c', 'd', 'e', 'f');
    const valueArb = nat();
    await assertGenerateEquivalentTo(
      (extra: Extra) => dictionary(keyArb, valueArb, extra.constraints),
      (extra: Extra) =>
        tuple(
          uniqueArray(tuple(keyArb, valueArb), {
            minLength: extra.constraints?.minKeys,
            maxLength: extra.constraints?.maxKeys,
            selector: (entry) => entry[0],
            comparator: 'SameValue',
          }),
          extra.constraints?.noNullPrototype ? constant(false) : boolean(),
        ).map(keyValuePairsToObjectMapper, keyValuePairsToObjectUnmapper),
      { extraParameters, isEqualContext: (c1, c2) => expect(c1).toEqual(c2) },
    );
  });
});

// Helpers

class FromKeysArbitrary<K extends PropertyKey> extends Arbitrary<K> {
  readonly keys: PropertyKey[];
  constructor(readonly source: K[]) {
    super();
    // Numbers will become strings when used in an object.
    this.keys = source.map((source) => (typeof source === 'number' ? String(source) : source));
  }
  generate(mrng: Random, _biasFactor: number): Value<K> {
    const index = mrng.nextInt(0, this.source.length - 1);
    return new Value(this.source[index], undefined);
  }
  canShrinkWithoutContext(value: unknown): value is K {
    return this.keys.includes(value as any);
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
    // includes might mix 0 and -0
    return this.source.includes(value as any);
  }
  shrink(_value: V, _context?: unknown): IteratorObject<Value<V>> {
    return nil;
  }
}
