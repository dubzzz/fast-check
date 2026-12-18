import { describe, it, expect, vi } from 'vitest';
import { nil } from '../../utils/iterator.js';
import type { MockInstance } from 'vitest';
import * as fc from 'fast-check';
import { IntegerArbitrary } from './IntegerArbitrary.js';
import { Value } from '../../check/arbitrary/definition/Value.js';
import { fakeRandom } from '../__test-helpers__/RandomHelpers.js';
import {
  assertProduceValuesShrinkableWithoutContext,
  assertProduceCorrectValues,
  assertShrinkProducesSameValueWithoutInitialContext,
  assertShrinkProducesStrictlySmallerValue,
  assertProduceSameValueGivenSameSeed,
} from '../__test-helpers__/ArbitraryAssertions.js';
import { buildShrinkTree, renderTree, walkTree } from '../__test-helpers__/ShrinkTree.js';

import * as BiasedIntegerModesMock from './helpers/BiasedIntegerModes.js';
import * as BiasNumericRangeMock from './helpers/BiasNumericRange.js';
import * as ShrinkIntegerMock from './helpers/ShrinkInteger.js';
import { declareCleaningHooksForSpies } from '../__test-helpers__/SpyCleaner.js';

describe('IntegerArbitrary', () => {
  declareCleaningHooksForSpies();

  describe('generate', () => {
    it('should never bias and generate the full range when biasFactor is not specified', async () =>
      await fc.assert(
        fc.property(fc.maxSafeInteger(), fc.maxSafeInteger(), fc.maxSafeInteger(), (a, b, c) => {
          // Arrange
          const [min, mid, max] = [a, b, c].sort((v1, v2) => v1 - v2);
          const { instance: mrng, nextInt } = fakeRandom();
          nextInt.mockReturnValueOnce(mid);

          // Act
          const arb = new IntegerArbitrary(min, max);
          const out = arb.generate(mrng, undefined);

          // Assert
          expect(out.value).toBe(mid);
          expect(nextInt).toHaveBeenCalledTimes(1);
          expect(nextInt).toHaveBeenCalledWith(min, max);
        }),
      ));

    it('should not always bias values (expect 1 times over biasFreq) and still generate full range when unbiased', async () =>
      await fc.assert(
        fc.property(
          fc.maxSafeInteger(),
          fc.maxSafeInteger(),
          fc.maxSafeInteger(),
          fc.integer({ min: 2 }),
          fc.nat(),
          (a, b, c, biasFactor, selectorSeed) => {
            // Arrange
            const [min, mid, max] = [a, b, c].sort((v1, v2) => v1 - v2);
            const { instance: mrng, nextInt } = fakeRandom();
            const firstUnbiased = Math.ceil(0x40000000 / biasFactor); // selectors below 1 / biasFactor mean bias
            nextInt.mockReturnValueOnce(firstUnbiased + (selectorSeed % (0x40000000 - firstUnbiased)));
            nextInt.mockReturnValueOnce(mid);
            const buildBiasedIntegerPoints = vi.spyOn(BiasedIntegerModesMock, 'buildBiasedIntegerPoints');
            const buildBiasedIntegerModes = vi.spyOn(BiasedIntegerModesMock, 'buildBiasedIntegerModes');
            const generateBiasedInteger = vi.spyOn(BiasedIntegerModesMock, 'generateBiasedInteger');

            // Act
            const arb = new IntegerArbitrary(min, max);
            const out = arb.generate(mrng, biasFactor);

            // Assert
            expect(out.value).toBe(mid);
            expect(nextInt).toHaveBeenCalledTimes(2);
            expect(nextInt).toHaveBeenNthCalledWith(1, 0, 0x3fffffff); // the selector of mode
            expect(nextInt).toHaveBeenNthCalledWith(2, min, max);
            expect(buildBiasedIntegerPoints).not.toHaveBeenCalled();
            expect(buildBiasedIntegerModes).not.toHaveBeenCalled();
            expect(generateBiasedInteger).not.toHaveBeenCalled();
          },
        ),
      ));

    it('should bias values (1 times over biasFreq) by using the modes built for its range', async () =>
      await fc.assert(
        fc.property(
          fc.maxSafeInteger(),
          fc.maxSafeInteger(),
          fc.maxSafeInteger(),
          fc.integer({ min: 2 }),
          fc.nat(),
          (a, b, c, biasFactor, selectorSeed) => {
            // Arrange
            const [min, mid, max] = [a, b, c].sort((v1, v2) => v1 - v2);
            const { instance: mrng, nextInt } = fakeRandom();
            const firstUnbiased = Math.ceil(0x40000000 / biasFactor); // selectors below 1 / biasFactor mean bias
            const rawSelector = selectorSeed % firstUnbiased;
            nextInt.mockReturnValueOnce(rawSelector);
            const pointLimits = [0, 0, 0, 0, 0, 0, 0]; // no exact value: the other modes own all the selectors
            const buildBiasedIntegerPoints = vi.spyOn(BiasedIntegerModesMock, 'buildBiasedIntegerPoints');
            buildBiasedIntegerPoints.mockReturnValueOnce(pointLimits);
            const biasedModes = [] as BiasedIntegerModesMock.BiasedIntegerModes;
            const buildBiasedIntegerModes = vi.spyOn(BiasedIntegerModesMock, 'buildBiasedIntegerModes');
            buildBiasedIntegerModes.mockReturnValueOnce(biasedModes);
            const generateBiasedInteger = vi.spyOn(BiasedIntegerModesMock, 'generateBiasedInteger');
            generateBiasedInteger.mockReturnValueOnce(mid);

            // Act
            const arb = new IntegerArbitrary(min, max);
            const out = arb.generate(mrng, biasFactor);

            // Assert
            expect(out.value).toBe(mid);
            expect(nextInt).toHaveBeenCalledTimes(1);
            expect(nextInt).toHaveBeenCalledWith(0, 0x3fffffff); // the selector of mode
            expect(buildBiasedIntegerPoints).toHaveBeenCalledTimes(1);
            expect(buildBiasedIntegerPoints).toHaveBeenCalledWith(min, max);
            expect(buildBiasedIntegerModes).toHaveBeenCalledTimes(1);
            expect(buildBiasedIntegerModes).toHaveBeenCalledWith(min, max, pointLimits);
            expect(generateBiasedInteger).toHaveBeenCalledTimes(1);
            expect(generateBiasedInteger).toHaveBeenCalledWith(biasedModes, expect.any(Number), mrng);
            // the selector received by the biased branch is itself uniform between 0 (included) and 1 (excluded)
            const selector = generateBiasedInteger.mock.calls[0][1];
            expect(selector).toBe((rawSelector * biasFactor) / 0x40000000);
            expect(selector).toBeGreaterThanOrEqual(0);
            expect(selector).toBeLessThan(1);
          },
        ),
      ));

    it('should give exact values without building the other modes when the selector falls on them', async () =>
      await fc.assert(
        fc.property(
          fc.maxSafeInteger(),
          fc.maxSafeInteger(),
          fc.integer({ min: 2 }),
          fc.nat(),
          (a, b, biasFactor, selectorSeed) => {
            // Arrange
            const [min, max] = a < b ? [a, b] : [b, a];
            const { instance: mrng, nextInt } = fakeRandom();
            nextInt.mockReturnValueOnce(selectorSeed % Math.ceil(0x40000000 / biasFactor));
            const buildBiasedIntegerPoints = vi.spyOn(BiasedIntegerModesMock, 'buildBiasedIntegerPoints');
            buildBiasedIntegerPoints.mockReturnValueOnce([1, 1, 1, 1, 1, 1, 1]); // the target owns all the selectors
            const buildBiasedIntegerModes = vi.spyOn(BiasedIntegerModesMock, 'buildBiasedIntegerModes');

            // Act
            const arb = new IntegerArbitrary(min, max);
            const out = arb.generate(mrng, biasFactor);

            // Assert
            expect(out.value).toBe(min <= 0 && max >= 0 ? 0 : min < 0 ? max : min);
            expect(nextInt).toHaveBeenCalledTimes(1); // the selector of mode, nothing else
            expect(buildBiasedIntegerModes).not.toHaveBeenCalled();
          },
        ),
      ));

    it('should build the exact values and the other modes of its biased branch only once', () => {
      // Arrange
      const { instance: mrng, nextInt } = fakeRandom();
      const buildBiasedIntegerPoints = vi.spyOn(BiasedIntegerModesMock, 'buildBiasedIntegerPoints');
      const buildBiasedIntegerModes = vi.spyOn(BiasedIntegerModesMock, 'buildBiasedIntegerModes');
      const arb = new IntegerArbitrary(-10, 100);

      // Act
      nextInt.mockReturnValueOnce(0); // first selector: owned by the target of the shrinker
      const out1 = arb.generate(mrng, 2);
      nextInt.mockReturnValueOnce(0);
      const out2 = arb.generate(mrng, 3);
      const pointsBuiltBefore = buildBiasedIntegerPoints.mock.calls.length;
      const modesBuiltBefore = buildBiasedIntegerModes.mock.calls.length;
      nextInt.mockReturnValueOnce(0x1fffffff).mockReturnValueOnce(42); // last selector of the biased branch for biasFactor 2
      arb.generate(mrng, 2);
      nextInt.mockReturnValueOnce(0x1fffffff).mockReturnValueOnce(42);
      arb.generate(mrng, 2);

      // Assert
      expect(out1.value).toBe(0);
      expect(out2.value).toBe(0);
      expect(pointsBuiltBefore).toBe(1);
      expect(modesBuiltBefore).toBe(0);
      expect(buildBiasedIntegerPoints).toHaveBeenCalledTimes(1);
      expect(buildBiasedIntegerModes).toHaveBeenCalledTimes(1);
    });

    it('should not build the modes of its biased branch if never biased', () => {
      // Arrange
      const { instance: mrng, nextInt } = fakeRandom();
      nextInt.mockReturnValue(42);
      const buildBiasedIntegerPoints = vi.spyOn(BiasedIntegerModesMock, 'buildBiasedIntegerPoints');
      const buildBiasedIntegerModes = vi.spyOn(BiasedIntegerModesMock, 'buildBiasedIntegerModes');
      const biasNumericRange = vi.spyOn(BiasNumericRangeMock, 'biasNumericRange');

      // Act
      const arb = new IntegerArbitrary(-10, 100);
      const out = arb.generate(mrng, undefined);

      // Assert
      expect(out.value).toBe(42);
      expect(buildBiasedIntegerPoints).not.toHaveBeenCalled();
      expect(buildBiasedIntegerModes).not.toHaveBeenCalled();
      expect(biasNumericRange).not.toHaveBeenCalled();
    });
  });

  describe('generate (legacy bias)', () => {
    it('should never bias and generate the full range when biasFactor is not specified', async () =>
      await fc.assert(
        fc.property(fc.maxSafeInteger(), fc.maxSafeInteger(), fc.maxSafeInteger(), (a, b, c) => {
          // Arrange
          const [min, mid, max] = [a, b, c].sort((v1, v2) => v1 - v2);
          const { instance: mrng, nextInt } = fakeRandom();
          nextInt.mockReturnValueOnce(mid);

          // Act
          const arb = new IntegerArbitrary(min, max, true);
          const out = arb.generate(mrng, undefined);

          // Assert
          expect(out.value).toBe(mid);
          expect(nextInt).toHaveBeenCalledTimes(1);
          expect(nextInt).toHaveBeenCalledWith(min, max);
        }),
      ));

    it('should not always bias values (expect 1 times over biasFreq) and still generate full range when unbiased', async () =>
      await fc.assert(
        fc.property(
          fc.maxSafeInteger(),
          fc.maxSafeInteger(),
          fc.maxSafeInteger(),
          fc.integer({ min: 2 }),
          fc.nat(),
          (a, b, c, biasFactor, selectorSeed) => {
            // Arrange
            const [min, mid, max] = [a, b, c].sort((v1, v2) => v1 - v2);
            const { instance: mrng, nextInt } = fakeRandom();
            const firstUnbiased = Math.ceil(0x40000000 / biasFactor); // selectors below 1 / biasFactor mean bias
            nextInt.mockReturnValueOnce(firstUnbiased + (selectorSeed % (0x40000000 - firstUnbiased)));
            nextInt.mockReturnValueOnce(mid);

            // Act
            const arb = new IntegerArbitrary(min, max, true);
            const out = arb.generate(mrng, biasFactor);

            // Assert
            expect(out.value).toBe(mid);
            expect(nextInt).toHaveBeenCalledTimes(2);
            expect(nextInt).toHaveBeenNthCalledWith(1, 0, 0x3fffffff); // the selector of mode
            expect(nextInt).toHaveBeenNthCalledWith(2, min, max);
          },
        ),
      ));

    it('should bias values (1 times over biasFreq) by using one of the ranges from biasNumericRange', async () =>
      await fc.assert(
        fc.property(
          fc.maxSafeInteger(),
          fc.maxSafeInteger(),
          fc.maxSafeInteger(),
          fc.integer({ min: 2 }),
          fc.nat(),
          // Remark:
          // Following biasNumericRange is not fully identical to the onces that would be provided.
          // Range (in this stub) can be larger than the requested one. Not impacting from a unit-test point of view.
          fc.array(
            fc
              .tuple(fc.maxSafeInteger(), fc.maxSafeInteger())
              .map(([a, b]) => (a < b ? { min: a, max: b } : { min: b, max: a })),
            { minLength: 1 },
          ),
          (a, b, c, biasFactor, selectorSeed, ranges) => {
            // Arrange
            const [min, mid, max] = [a, b, c].sort((v1, v2) => v1 - v2);
            const { instance: mrng, nextInt } = fakeRandom();
            const firstUnbiased = Math.ceil(0x40000000 / biasFactor); // selectors below 1 / biasFactor mean bias
            const rawSelector = selectorSeed % firstUnbiased;
            nextInt.mockReturnValueOnce(rawSelector);
            nextInt.mockReturnValueOnce(mid); // Remark: this value will most of the time be outside of requested range
            const biasNumericRange = vi.spyOn(BiasNumericRangeMock, 'biasNumericRange') as unknown as MockInstance<
              (min: number, max: number, logLike: (n: number) => number) => { min: number; max: number }[]
            >;
            biasNumericRange.mockReturnValueOnce(ranges);
            const buildBiasedIntegerModes = vi.spyOn(BiasedIntegerModesMock, 'buildBiasedIntegerModes');

            // Act
            const arb = new IntegerArbitrary(min, max, true);
            const out = arb.generate(mrng, biasFactor);

            // Assert
            expect(out.value).toBe(mid);
            expect(biasNumericRange).toHaveBeenCalledTimes(1);
            expect(biasNumericRange).toHaveBeenCalledWith(min, max, expect.any(Function));
            expect(buildBiasedIntegerModes).not.toHaveBeenCalled();
            expect(nextInt).toHaveBeenCalledTimes(2);
            expect(nextInt).toHaveBeenNthCalledWith(1, 0, 0x3fffffff); // the selector of mode
            // the range is derived from the selector received by the biased branch, no other random draw
            const selector = (rawSelector * biasFactor) / 0x40000000;
            const selectedRange = BiasedIntegerModesMock.legacyRangeIndex(selector, ranges.length);
            expect(nextInt).toHaveBeenNthCalledWith(2, ranges[selectedRange].min, ranges[selectedRange].max);
            if (selector < 2 / 3) {
              expect(selectedRange).toBe(0); // arbitrary is supposed to prefer the first entry
            }
          },
        ),
      ));
  });

  describe('canShrinkWithoutContext', () => {
    it('should always tells it can generate values included in the requested range', async () =>
      await fc.assert(
        fc.property(fc.maxSafeInteger(), fc.maxSafeInteger(), fc.maxSafeInteger(), (a, b, c) => {
          // Arrange
          const [min, mid, max] = [a, b, c].sort((v1, v2) => v1 - v2);

          // Act
          const arb = new IntegerArbitrary(min, max);
          const out = arb.canShrinkWithoutContext(mid);

          // Assert
          expect(out).toBe(true);
        }),
      ));

    it('should always reject values outside of the requested range', async () =>
      await fc.assert(
        fc.property(
          fc.maxSafeInteger(),
          fc.maxSafeInteger(),
          fc.maxSafeInteger(),
          fc.constantFrom(...(['lower', 'higher'] as const)),
          (a, b, c, position) => {
            // Arrange
            const s = [a, b, c].sort((v1, v2) => v1 - v2);
            const [min, max, requested] = position === 'lower' ? [s[1], s[2], s[0]] : [s[0], s[1], s[2]];
            fc.pre(requested !== min && requested !== max);

            // Act
            const arb = new IntegerArbitrary(min, max);
            const out = arb.canShrinkWithoutContext(requested);

            // Assert
            expect(out).toBe(false);
          },
        ),
      ));

    it.each`
      requested
      ${'1'}
      ${1.5}
      ${-0}
      ${Number.NaN}
      ${''}
      ${{}}
    `('should always reject non integral values like $requested', ({ requested }) => {
      // Arrange
      const min = 0;
      const max = 100;

      // Act
      const arb = new IntegerArbitrary(min, max);
      const out = arb.canShrinkWithoutContext(requested);

      // Assert
      expect(out).toBe(false);
    });
  });

  describe('shrink', () => {
    it('should always call shrink helper when no context provided', async () =>
      await fc.assert(
        fc.property(fc.maxSafeNat(), fc.maxSafeNat(), fc.maxSafeNat(), (a, b, c) => {
          // Arrange
          const [min, mid, max] = [a, b, c].sort((v1, v2) => v1 - v2);
          const expectedShrinks = nil;
          const shrinkInteger = vi.spyOn(ShrinkIntegerMock, 'shrinkInteger');
          shrinkInteger.mockReturnValueOnce(expectedShrinks);

          // Act
          const arb = new IntegerArbitrary(min, max);
          const shrinks = arb.shrink(mid, undefined);

          // Assert
          expect(shrinks).toBe(expectedShrinks);
          expect(shrinkInteger).toHaveBeenCalledTimes(1);
          expect(shrinkInteger).toHaveBeenCalledWith(mid, expect.any(Number), true);
        }),
      ));
  });
});

describe('IntegerArbitrary (integration)', () => {
  type Extra = { min: number; max: number; legacyBias: boolean };
  const extraParameters: fc.Arbitrary<Extra> = fc
    .tuple(fc.maxSafeInteger(), fc.maxSafeInteger(), fc.boolean())
    .map(([a, b, legacyBias]) => (a < b ? { min: a, max: b, legacyBias } : { min: b, max: a, legacyBias }));

  const isCorrect = (value: number, extra: Extra) =>
    typeof value === 'number' &&
    Number.isInteger(value) &&
    !Object.is(value, -0) &&
    extra.min <= value &&
    value <= extra.max;

  const isStrictlySmaller = (v1: number, v2: number) => Math.abs(v1) < Math.abs(v2);

  const integerBuilder = (extra: Extra) => new IntegerArbitrary(extra.min, extra.max, extra.legacyBias);

  it('should produce the same values given the same seed', async () => {
    await assertProduceSameValueGivenSameSeed(integerBuilder, { extraParameters });
  });

  it('should only produce correct values', async () => {
    await assertProduceCorrectValues(integerBuilder, isCorrect, { extraParameters });
  });

  it('should produce values seen as shrinkable without any context', async () => {
    await assertProduceValuesShrinkableWithoutContext(integerBuilder, { extraParameters });
  });

  it('should be able to shrink to the same values without initial context', async () => {
    await assertShrinkProducesSameValueWithoutInitialContext(integerBuilder, { extraParameters });
  });

  it('should shrink towards strictly smaller values', async () => {
    await assertShrinkProducesStrictlySmallerValue(integerBuilder, isStrictlySmaller, { extraParameters });
  });

  describe('shrink', () => {
    it('should build a mirrored version of the shrinking tree if we negate all the values', async () =>
      await fc.assert(
        fc.property(
          fc.maxSafeInteger(),
          fc.integer({ min: 0, max: 20 }), // larger trees might be too wide
          fc.integer({ min: 0, max: 20 }),
          (start, o1, o2) => {
            // Arrange
            fc.pre(start + o1 <= Number.MAX_SAFE_INTEGER);
            fc.pre(start + o2 <= Number.MAX_SAFE_INTEGER);
            const min = start;
            const [mid, max] = o1 < o2 ? [min + o1, min + o2] : [min + o2, min + o1];
            const arb = new IntegerArbitrary(min, max);
            const arbNegate = new IntegerArbitrary(max !== 0 ? -max : 0, min !== 0 ? -min : min); // !==0 to avoid -0

            // Act
            const source = new Value(mid, undefined);
            const sourceNegate = new Value(mid !== 0 ? -mid : 0, undefined); // !==0 to avoid -0
            const tree = buildShrinkTree(arb, source);
            const treeNegate = buildShrinkTree(arbNegate, sourceNegate);
            const flat: number[] = [];
            const flatNegate: number[] = [];
            walkTree(tree, (v) => flat.push(v));
            walkTree(treeNegate, (v) => flatNegate.push(v !== 0 ? -v : 0));

            // Assert
            expect(arb.canShrinkWithoutContext(source.value)).toBe(true);
            expect(arbNegate.canShrinkWithoutContext(sourceNegate.value)).toBe(true);
            expect(flatNegate).toEqual(flat);
          },
        ),
      ));

    it('should build an offset version of the shrinking tree if we offset all the values (keep every value >=0)', async () =>
      await fc.assert(
        fc.property(
          fc.integer({ min: 0, max: Number.MAX_SAFE_INTEGER }),
          fc.integer({ min: 0, max: 20 }), // larger trees might be too wide
          fc.integer({ min: 0, max: 20 }),
          fc.integer({ min: 0, max: Number.MAX_SAFE_INTEGER }),
          (start, o1, o2, offset) => {
            // Arrange
            fc.pre(start + o1 + offset <= Number.MAX_SAFE_INTEGER);
            fc.pre(start + o2 + offset <= Number.MAX_SAFE_INTEGER);
            const min = start;
            const [mid, max] = o1 < o2 ? [min + o1, min + o2] : [min + o2, min + o1];
            const arb = new IntegerArbitrary(min, max);
            const arbOffset = new IntegerArbitrary(min + offset, max + offset);

            // Act
            const source = new Value(mid, undefined);
            const sourceOffset = new Value(mid + offset, undefined);
            const tree = buildShrinkTree(arb, source);
            const treeOffset = buildShrinkTree(arbOffset, sourceOffset);
            const flat: number[] = [];
            const flatOffset: number[] = [];
            walkTree(tree, (v) => flat.push(v));
            walkTree(treeOffset, (v) => flatOffset.push(v - offset));

            // Assert
            expect(arb.canShrinkWithoutContext(source.value)).toBe(true);
            expect(arbOffset.canShrinkWithoutContext(sourceOffset.value)).toBe(true);
            expect(flatOffset).toEqual(flat);
          },
        ),
      ));

    it('should shrink strictly positive value for positive range including zero', () => {
      // Arrange
      const arb = new IntegerArbitrary(0, 10);
      const source = new Value(8, undefined);

      // Act
      const tree = buildShrinkTree(arb, source);
      const renderedTree = renderTree(tree).join('\n');

      // Assert
      expect(arb.canShrinkWithoutContext(source.value)).toBe(true);
      //   When there is no more option, the shrinker retry one time with the value
      //   current-1 to check if something that changed outside (another value not itself)
      //   may have changed the situation.
      expect(renderedTree).toMatchInlineSnapshot(`
          "8
          ├> 0
          ├> 4
          |  ├> 2
          |  |  └> 1
          |  |     └> 0
          |  └> 3
          |     └> 2
          |        ├> 0
          |        └> 1
          |           └> 0
          ├> 6
          |  └> 5
          |     └> 4
          |        ├> 0
          |        ├> 2
          |        |  └> 1
          |        |     └> 0
          |        └> 3
          |           └> 2
          |              ├> 0
          |              └> 1
          |                 └> 0
          └> 7
             └> 6
                ├> 0
                ├> 3
                |  └> 2
                |     └> 1
                |        └> 0
                └> 5
                   └> 4
                      └> 3
                         ├> 0
                         └> 2
                            └> 1
                               └> 0"
        `);

      // Remarks:
      // * When we shrink 5 in path 8 > 6 > 5
      //   we already now that 4 passed so we now that the smallest failing case
      //   to look for is >= 5
      // * Same thing when we shrink 6 in path 8 > 6
      // * When we shrink 7 in path 8 > 7
      //   we already now that 6 passed so we now that the smallest failing case
      //   to look for is >= 7
    });

    it('should shrink strictly positive value for range not including zero', () => {
      // Arrange
      const arb = new IntegerArbitrary(10, 20);
      const source = new Value(18, undefined);

      // Act
      const tree = buildShrinkTree(arb, source);
      const renderedTree = renderTree(tree).join('\n');

      // Assert
      expect(arb.canShrinkWithoutContext(source.value)).toBe(true);
      //   As the range [10, 20] and the value 18
      //   are just offset by +10 compared to the first case,
      //   the rendered tree will be offset by 10 too
      expect(renderedTree).toMatchInlineSnapshot(`
          "18
          ├> 10
          ├> 14
          |  ├> 12
          |  |  └> 11
          |  |     └> 10
          |  └> 13
          |     └> 12
          |        ├> 10
          |        └> 11
          |           └> 10
          ├> 16
          |  └> 15
          |     └> 14
          |        ├> 10
          |        ├> 12
          |        |  └> 11
          |        |     └> 10
          |        └> 13
          |           └> 12
          |              ├> 10
          |              └> 11
          |                 └> 10
          └> 17
             └> 16
                ├> 10
                ├> 13
                |  └> 12
                |     └> 11
                |        └> 10
                └> 15
                   └> 14
                      └> 13
                         ├> 10
                         └> 12
                            └> 11
                               └> 10"
        `);
    });

    it('should shrink strictly negative value for negative range including zero', () => {
      // Arrange
      const arb = new IntegerArbitrary(-10, 0);
      const source = new Value(-8, undefined);

      // Act
      const tree = buildShrinkTree(arb, source);
      const renderedTree = renderTree(tree).join('\n');

      // Assert
      expect(arb.canShrinkWithoutContext(source.value)).toBe(true);
      //   As the range [-10, 0] and the value -8
      //   are the opposite of first case, the rendered tree will be the same except
      //   it contains opposite values
      expect(renderedTree).toMatchInlineSnapshot(`
          "-8
          ├> 0
          ├> -4
          |  ├> -2
          |  |  └> -1
          |  |     └> 0
          |  └> -3
          |     └> -2
          |        ├> 0
          |        └> -1
          |           └> 0
          ├> -6
          |  └> -5
          |     └> -4
          |        ├> 0
          |        ├> -2
          |        |  └> -1
          |        |     └> 0
          |        └> -3
          |           └> -2
          |              ├> 0
          |              └> -1
          |                 └> 0
          └> -7
             └> -6
                ├> 0
                ├> -3
                |  └> -2
                |     └> -1
                |        └> 0
                └> -5
                   └> -4
                      └> -3
                         ├> 0
                         └> -2
                            └> -1
                               └> 0"
        `);
    });
  });
});
