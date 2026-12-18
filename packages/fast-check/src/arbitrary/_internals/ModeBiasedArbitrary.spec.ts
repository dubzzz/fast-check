import { describe, it, expect, vi } from 'vitest';
import * as fc from 'fast-check';
import { xorshift128plus } from 'pure-rand/generator/xorshift128plus';
import { alwaysBiasedFactor, ModeBiasedArbitrary } from './ModeBiasedArbitrary.js';
import type { Arbitrary } from '../../check/arbitrary/definition/Arbitrary.js';
import { Value } from '../../check/arbitrary/definition/Value.js';
import { Random } from '../../random/generator/Random.js';
import { bigInt } from '../bigInt.js';
import { integer } from '../integer.js';
import { fakeArbitrary } from '../__test-helpers__/ArbitraryHelpers.js';
import { fakeRandom } from '../__test-helpers__/RandomHelpers.js';
import { declareCleaningHooksForSpies } from '../__test-helpers__/SpyCleaner.js';

/** Raw value given by nextInt to produce a mode selector strictly below 1 / biasFactor */
function biasedSelectorArb() {
  return fc
    .tuple(fc.integer({ min: 1, max: 1000 }), fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true }))
    .map(([biasFactor, ratio]) => {
      const numBiased = Math.ceil(0x40000000 / biasFactor); // raw values from 0 to numBiased - 1 are below 1 / biasFactor
      return { biasFactor, rawSelector: Math.floor(ratio * numBiased) };
    });
}

/** Raw value given by nextInt to produce a mode selector above or equal to 1 / biasFactor */
function unbiasedSelectorArb() {
  return fc
    .tuple(fc.integer({ min: 2, max: 1000 }), fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true }))
    .map(([biasFactor, ratio]) => {
      const numBiased = Math.ceil(0x40000000 / biasFactor);
      return { biasFactor, rawSelector: numBiased + Math.floor(ratio * (0x40000000 - numBiased)) };
    });
}

/** Concrete version of ModeBiasedArbitrary relying on mocks */
class TestModeBiasedArbitrary<T> extends ModeBiasedArbitrary<T> {
  constructor(
    readonly sourceBuilder: () => Arbitrary<T>,
    readonly biasedNumbers: (mrng: Random, position: number) => number | undefined,
    readonly mapper: (biasedNumber: number) => T,
  ) {
    super();
  }
  protected buildSource(): Arbitrary<T> {
    return this.sourceBuilder();
  }
  protected nextBiased(mrng: Random, position: number): number | undefined {
    return this.biasedNumbers(mrng, position);
  }
  protected fromBiased(biasedNumber: number): T {
    return this.mapper(biasedNumber);
  }
}

describe('ModeBiasedArbitrary', () => {
  declareCleaningHooksForSpies();

  it('should behave exactly as the source arbitrary when no bias is requested', () => {
    // Arrange
    const { instance: source, generate } = fakeArbitrary<number>();
    const expectedValue = new Value(42, Symbol('context'));
    generate.mockReturnValue(expectedValue);
    const biasedNumbers = vi.fn();
    const { instance: mrng, nextInt } = fakeRandom();

    // Act
    const arb = new TestModeBiasedArbitrary(
      () => source,
      biasedNumbers,
      (v: number) => v,
    );
    const out = arb.generate(mrng, undefined);

    // Assert
    expect(out).toBe(expectedValue);
    expect(generate).toHaveBeenCalledTimes(1);
    expect(generate).toHaveBeenCalledWith(mrng, undefined);
    expect(biasedNumbers).not.toHaveBeenCalled();
    expect(nextInt).not.toHaveBeenCalled();
  });

  it('should take non-biased values of the source whenever the mode selector is above 1 / biasFactor', async () =>
    await fc.assert(
      fc.property(unbiasedSelectorArb(), ({ biasFactor, rawSelector }) => {
        // Arrange
        const { instance: source, generate } = fakeArbitrary<number>();
        const expectedValue = new Value(42, Symbol('context'));
        generate.mockReturnValue(expectedValue);
        const biasedNumbers = vi.fn();
        const { instance: mrng, nextInt } = fakeRandom();
        nextInt.mockReturnValueOnce(rawSelector);

        // Act
        const arb = new TestModeBiasedArbitrary(
          () => source,
          biasedNumbers,
          (v: number) => v,
        );
        const out = arb.generate(mrng, biasFactor);

        // Assert
        expect(out).toBe(expectedValue);
        expect(nextInt).toHaveBeenCalledTimes(1);
        expect(nextInt).toHaveBeenCalledWith(0, 0x3fffffff);
        expect(generate).toHaveBeenCalledTimes(1);
        expect(generate).toHaveBeenCalledWith(mrng, undefined);
        expect(biasedNumbers).not.toHaveBeenCalled();
      }),
    ));

  it('should take biased numbers whenever the mode selector is below 1 / biasFactor, without building the source', async () =>
    await fc.assert(
      fc.property(biasedSelectorArb(), fc.integer(), ({ biasFactor, rawSelector }, biasedNumber) => {
        // Arrange
        const sourceBuilder = vi.fn();
        const biasedNumbers = vi.fn().mockReturnValue(biasedNumber);
        const mapper = (v: number) => `mapped:${v}`;
        const { instance: mrng, nextInt } = fakeRandom();
        nextInt.mockReturnValueOnce(rawSelector);

        // Act
        const arb = new TestModeBiasedArbitrary<string>(sourceBuilder, biasedNumbers, mapper);
        const out = arb.generate(mrng, biasFactor);

        // Assert
        expect(out.value).toBe(mapper(biasedNumber));
        expect(out.context).toBe(biasedNumber);
        expect(sourceBuilder).not.toHaveBeenCalled();
        expect(biasedNumbers).toHaveBeenCalledTimes(1);
        const [usedMrng, position] = biasedNumbers.mock.calls[0];
        expect(usedMrng).toBe(mrng);
        expect(position).toBe((rawSelector / 0x40000000) * biasFactor);
        expect(position).toBeGreaterThanOrEqual(0);
        expect(position).toBeLessThan(1);
      }),
    ));

  it('should only build the source arbitrary once', () => {
    // Arrange
    const { instance: source, generate, canShrinkWithoutContext } = fakeArbitrary<number>();
    generate.mockReturnValue(new Value(1, undefined));
    canShrinkWithoutContext.mockReturnValue(true);
    const sourceBuilder = vi.fn().mockReturnValue(source);
    const { instance: mrng, nextInt } = fakeRandom();
    nextInt.mockReturnValue(0x3fffffff);

    // Act
    const arb = new TestModeBiasedArbitrary(sourceBuilder, vi.fn(), (v: number) => v);
    arb.generate(mrng, undefined);
    arb.generate(mrng, 2);
    arb.canShrinkWithoutContext(1);
    arb.generate(mrng, undefined);

    // Assert
    expect(sourceBuilder).toHaveBeenCalledTimes(1);
    expect(generate).toHaveBeenCalledTimes(3);
  });

  it('should ask the source for one of its biased values whenever there is no biased number', async () =>
    await fc.assert(
      fc.property(biasedSelectorArb(), ({ biasFactor, rawSelector }) => {
        // Arrange
        const { instance: source, generate } = fakeArbitrary<number>();
        const expectedValue = new Value(42, Symbol('context'));
        generate.mockReturnValue(expectedValue);
        const biasedNumbers = vi.fn().mockReturnValue(undefined);
        const { instance: mrng, nextInt } = fakeRandom();
        nextInt.mockReturnValueOnce(rawSelector);

        // Act
        const arb = new TestModeBiasedArbitrary(
          () => source,
          biasedNumbers,
          (v: number) => v,
        );
        const out = arb.generate(mrng, biasFactor);

        // Assert
        expect(out).toBe(expectedValue);
        expect(generate).toHaveBeenCalledTimes(1);
        expect(generate).toHaveBeenCalledWith(mrng, alwaysBiasedFactor);
      }),
    ));

  it('should shrink values built out of biased numbers as values without any context of the source', () => {
    // Arrange
    const { instance: source, shrink } = fakeArbitrary<Date>();
    const shrunkValue = new Value(new Date(1), Symbol('context'));
    shrink.mockReturnValue(Iterator.from([shrunkValue]));
    const { instance: mrng, nextInt } = fakeRandom();
    nextInt.mockReturnValueOnce(0);
    const arb = new TestModeBiasedArbitrary(
      () => source,
      () => 1000,
      (t: number) => new Date(t),
    );
    const biased = arb.generate(mrng, 2);
    biased.value.setTime(-5); // the shrinker should not depend on alterations done on the value

    // Act
    const shrinks = [...arb.shrink(biased.value, biased.context)];

    // Assert
    expect(shrinks).toEqual([shrunkValue]);
    expect(shrink).toHaveBeenCalledTimes(1);
    expect(shrink).toHaveBeenCalledWith(new Date(1000), undefined);
  });

  it('should forward the shrink of values coming from the source with their context', () => {
    // Arrange
    const { instance: source, shrink } = fakeArbitrary<number>();
    const shrunkValue = new Value(1, Symbol('context'));
    shrink.mockReturnValue(Iterator.from([shrunkValue]));
    const context = Symbol('source-context');

    // Act
    const arb = new TestModeBiasedArbitrary(
      () => source,
      vi.fn(),
      (v: number) => v,
    );
    const shrinks = [...arb.shrink(5, context)];

    // Assert
    expect(shrinks).toEqual([shrunkValue]);
    expect(shrink).toHaveBeenCalledWith(5, context);
  });

  it('should forward canShrinkWithoutContext to the source', async () =>
    await fc.assert(
      fc.property(fc.anything(), fc.boolean(), (value, expected) => {
        // Arrange
        const { instance: source, canShrinkWithoutContext } = fakeArbitrary<unknown>();
        canShrinkWithoutContext.mockReturnValue(expected);

        // Act
        const arb = new TestModeBiasedArbitrary(
          () => source,
          vi.fn(),
          (v: unknown) => v,
        );
        const out = arb.canShrinkWithoutContext(value);

        // Assert
        expect(out).toBe(expected);
        expect(canShrinkWithoutContext).toHaveBeenCalledWith(value);
      }),
    ));
});

describe('alwaysBiasedFactor', () => {
  // The legacy mode of ModeBiasedArbitrary relies on: integer-based arbitraries called with alwaysBiasedFactor
  // only produce biased values, ie. values close to the corner cases of their range (here: 0, min and max).
  // Unbiased values are uniformly spread over the range: almost none of them would be that close.

  /** Share of the values standing within range / 1000 of 0, min or max */
  function shareCloseToCornerCases(values: number[], min: number, max: number): number {
    const margin = (max - min) / 1000;
    const isClose = (v: number) => Math.abs(v) <= margin || v - min <= margin || max - v <= margin;
    return values.filter(isClose).length / values.length;
  }

  it('should make integer only produce biased values', () => {
    // Arrange
    const min = -(2 ** 40);
    const max = 2 ** 41;
    const arb = integer({ min, max }).map(
      (v) => v + 0,
      (v) => v as number,
    );
    const mrng = new Random(xorshift128plus(42));

    // Act
    const biased = [...Array(1000)].map(() => arb.generate(mrng, alwaysBiasedFactor).value);
    const unbiased = [...Array(1000)].map(() => arb.generate(mrng, undefined).value);

    // Assert
    expect(shareCloseToCornerCases(biased, min, max)).toBeGreaterThan(0.9);
    expect(shareCloseToCornerCases(unbiased, min, max)).toBeLessThan(0.1);
  });

  it('should make bigInt only produce biased values', () => {
    // Arrange
    const min = -(2n ** 63n);
    const max = 2n ** 64n;
    const arb = bigInt({ min, max }).map(
      (v) => Number(v),
      (v) => BigInt(v as number),
    );
    const mrng = new Random(xorshift128plus(42));

    // Act
    const biased = [...Array(1000)].map(() => arb.generate(mrng, alwaysBiasedFactor).value);
    const unbiased = [...Array(1000)].map(() => arb.generate(mrng, undefined).value);

    // Assert
    expect(shareCloseToCornerCases(biased, Number(min), Number(max))).toBeGreaterThan(0.9);
    expect(shareCloseToCornerCases(unbiased, Number(min), Number(max))).toBeLessThan(0.1);
  });
});
