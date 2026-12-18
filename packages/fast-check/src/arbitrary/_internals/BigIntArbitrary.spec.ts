import { describe, it, expect, vi } from 'vitest';
import { nil } from '../../utils/iterator.js';
import * as fc from 'fast-check';
import { BigIntArbitrary } from './BigIntArbitrary.js';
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
import * as ShrinkBigIntMock from './helpers/ShrinkBigInt.js';
import { declareCleaningHooksForSpies } from '../__test-helpers__/SpyCleaner.js';

describe('BigIntArbitrary', () => {
  declareCleaningHooksForSpies();

  describe('generate', () => {
    it('should never bias and generate the full range when biasFactor is not specified', async () =>
      await fc.assert(
        fc.property(fc.bigInt(), fc.bigInt(), fc.bigInt(), (a, b, c) => {
          // Arrange
          const [min, mid, max] = [a, b, c].sort((v1, v2) => Number(v1 - v2));
          const { instance: mrng, nextBigInt } = fakeRandom();
          nextBigInt.mockReturnValueOnce(mid);

          // Act
          const arb = new BigIntArbitrary(min, max);
          const out = arb.generate(mrng, undefined);

          // Assert
          expect(out.value).toBe(mid);
          expect(nextBigInt).toHaveBeenCalledTimes(1);
          expect(nextBigInt).toHaveBeenCalledWith(min, max);
        }),
      ));

    it('should not always bias values (expect 1 times over biasFreq) and still generate full range when unbiased', async () =>
      await fc.assert(
        fc.property(
          fc.bigInt(),
          fc.bigInt(),
          fc.bigInt(),
          fc.integer({ min: 2 }),
          fc.nat(),
          (a, b, c, biasFactor, selectorSeed) => {
            // Arrange
            const [min, mid, max] = [a, b, c].sort((v1, v2) => Number(v1 - v2));
            const { instance: mrng, nextInt, nextBigInt } = fakeRandom();
            const firstUnbiased = Math.ceil(0x40000000 / biasFactor); // selectors below 1 / biasFactor mean bias
            nextInt.mockReturnValueOnce(firstUnbiased + (selectorSeed % (0x40000000 - firstUnbiased)));
            nextBigInt.mockReturnValueOnce(mid);
            const buildBiasedBigIntPoints = vi.spyOn(BiasedIntegerModesMock, 'buildBiasedBigIntPoints');
            const buildBiasedBigIntModes = vi.spyOn(BiasedIntegerModesMock, 'buildBiasedBigIntModes');
            const generateBiasedBigInt = vi.spyOn(BiasedIntegerModesMock, 'generateBiasedBigInt');

            // Act
            const arb = new BigIntArbitrary(min, max);
            const out = arb.generate(mrng, biasFactor);

            // Assert
            expect(out.value).toBe(mid);
            expect(nextInt).toHaveBeenCalledTimes(1);
            expect(nextInt).toHaveBeenCalledWith(0, 0x3fffffff); // the selector of mode
            expect(nextBigInt).toHaveBeenCalledTimes(1);
            expect(nextBigInt).toHaveBeenCalledWith(min, max);
            expect(buildBiasedBigIntPoints).not.toHaveBeenCalled();
            expect(buildBiasedBigIntModes).not.toHaveBeenCalled();
            expect(generateBiasedBigInt).not.toHaveBeenCalled();
          },
        ),
      ));

    it('should bias values (1 times over biasFreq) by using the modes built for its range', async () =>
      await fc.assert(
        fc.property(
          fc.bigInt(),
          fc.bigInt(),
          fc.bigInt(),
          fc.integer({ min: 2 }),
          fc.nat(),
          (a, b, c, biasFactor, selectorSeed) => {
            // Arrange
            const [min, mid, max] = [a, b, c].sort((v1, v2) => Number(v1 - v2));
            const { instance: mrng, nextInt, nextBigInt } = fakeRandom();
            const firstUnbiased = Math.ceil(0x40000000 / biasFactor); // selectors below 1 / biasFactor mean bias
            const rawSelector = selectorSeed % firstUnbiased;
            nextInt.mockReturnValueOnce(rawSelector);
            const pointLimits = [0, 0, 0, 0, 0, 0, 0]; // no exact value: the other modes own all the selectors
            const buildBiasedBigIntPoints = vi.spyOn(BiasedIntegerModesMock, 'buildBiasedBigIntPoints');
            buildBiasedBigIntPoints.mockReturnValueOnce(pointLimits);
            const biasedModes = { layout: [], values: [] } as BiasedIntegerModesMock.BiasedBigIntModes;
            const buildBiasedBigIntModes = vi.spyOn(BiasedIntegerModesMock, 'buildBiasedBigIntModes');
            buildBiasedBigIntModes.mockReturnValueOnce(biasedModes);
            const generateBiasedBigInt = vi.spyOn(BiasedIntegerModesMock, 'generateBiasedBigInt');
            generateBiasedBigInt.mockReturnValueOnce(mid);

            // Act
            const arb = new BigIntArbitrary(min, max);
            const out = arb.generate(mrng, biasFactor);

            // Assert
            expect(out.value).toBe(mid);
            expect(nextInt).toHaveBeenCalledTimes(1);
            expect(nextInt).toHaveBeenCalledWith(0, 0x3fffffff); // the selector of mode
            expect(nextBigInt).not.toHaveBeenCalled();
            expect(buildBiasedBigIntPoints).toHaveBeenCalledTimes(1);
            expect(buildBiasedBigIntPoints).toHaveBeenCalledWith(min, max, 0);
            expect(buildBiasedBigIntModes).toHaveBeenCalledTimes(1);
            expect(buildBiasedBigIntModes).toHaveBeenCalledWith(min, max, pointLimits, 0);
            expect(generateBiasedBigInt).toHaveBeenCalledTimes(1);
            expect(generateBiasedBigInt).toHaveBeenCalledWith(biasedModes, expect.any(Number), mrng);
            // the selector received by the biased branch is itself uniform between 0 (included) and 1 (excluded)
            const selector = generateBiasedBigInt.mock.calls[0][1];
            expect(selector).toBe((rawSelector * biasFactor) / 0x40000000);
            expect(selector).toBeGreaterThanOrEqual(0);
            expect(selector).toBeLessThan(1);
          },
        ),
      ));

    it('should give exact values without building the other modes when the selector falls on them', async () =>
      await fc.assert(
        fc.property(fc.bigInt(), fc.bigInt(), fc.integer({ min: 2 }), fc.nat(), (a, b, biasFactor, selectorSeed) => {
          // Arrange
          const [min, max] = a < b ? [a, b] : [b, a];
          const { instance: mrng, nextInt, nextBigInt } = fakeRandom();
          nextInt.mockReturnValueOnce(selectorSeed % Math.ceil(0x40000000 / biasFactor));
          const buildBiasedBigIntPoints = vi.spyOn(BiasedIntegerModesMock, 'buildBiasedBigIntPoints');
          buildBiasedBigIntPoints.mockReturnValueOnce([1, 1, 1, 1, 1, 1, 1]); // the target owns all the selectors
          const buildBiasedBigIntModes = vi.spyOn(BiasedIntegerModesMock, 'buildBiasedBigIntModes');

          // Act
          const arb = new BigIntArbitrary(min, max);
          const out = arb.generate(mrng, biasFactor);

          // Assert
          expect(out.value).toBe(min <= 0n && max >= 0n ? 0n : min < 0n ? max : min);
          expect(nextInt).toHaveBeenCalledTimes(1); // the selector of mode, nothing else
          expect(nextBigInt).not.toHaveBeenCalled();
          expect(buildBiasedBigIntModes).not.toHaveBeenCalled();
        }),
      ));

    it('should build the exact values and the other modes of its biased branch only once', () => {
      // Arrange
      const { instance: mrng, nextInt, nextBigInt } = fakeRandom();
      nextBigInt.mockReturnValue(42n);
      const buildBiasedBigIntPoints = vi.spyOn(BiasedIntegerModesMock, 'buildBiasedBigIntPoints');
      const buildBiasedBigIntModes = vi.spyOn(BiasedIntegerModesMock, 'buildBiasedBigIntModes');
      const arb = new BigIntArbitrary(-10n, 100n);

      // Act
      nextInt.mockReturnValueOnce(0); // first selector: owned by the target of the shrinker
      const out1 = arb.generate(mrng, 2);
      nextInt.mockReturnValueOnce(0);
      const out2 = arb.generate(mrng, 3);
      const pointsBuiltBefore = buildBiasedBigIntPoints.mock.calls.length;
      const modesBuiltBefore = buildBiasedBigIntModes.mock.calls.length;
      nextInt.mockReturnValueOnce(0x1fffffff); // last selector of the biased branch for biasFactor 2
      arb.generate(mrng, 2);
      nextInt.mockReturnValueOnce(0x1fffffff);
      arb.generate(mrng, 2);

      // Assert
      expect(out1.value).toBe(0n);
      expect(out2.value).toBe(0n);
      expect(pointsBuiltBefore).toBe(1);
      expect(modesBuiltBefore).toBe(0);
      expect(buildBiasedBigIntPoints).toHaveBeenCalledTimes(1);
      expect(buildBiasedBigIntModes).toHaveBeenCalledTimes(1);
    });
  });

  describe('generate (legacy bias)', () => {
    it('should never bias and generate the full range when biasFactor is not specified', async () =>
      await fc.assert(
        fc.property(fc.bigInt(), fc.bigInt(), fc.bigInt(), (a, b, c) => {
          // Arrange
          const [min, mid, max] = [a, b, c].sort((v1, v2) => Number(v1 - v2));
          const { instance: mrng, nextInt, nextBigInt } = fakeRandom();
          nextBigInt.mockReturnValueOnce(mid);

          // Act
          const arb = new BigIntArbitrary(min, max, true);
          const out = arb.generate(mrng, undefined);

          // Assert
          expect(out.value).toBe(mid);
          expect(nextInt).not.toHaveBeenCalled();
          expect(nextBigInt).toHaveBeenCalledTimes(1);
          expect(nextBigInt).toHaveBeenCalledWith(min, max);
        }),
      ));

    it('should not always bias values (expect 1 times over biasFreq) and still generate full range when unbiased', async () =>
      await fc.assert(
        fc.property(
          fc.bigInt(),
          fc.bigInt(),
          fc.bigInt(),
          fc.integer({ min: 2 }),
          fc.nat(),
          (a, b, c, biasFactor, selectorSeed) => {
            // Arrange
            const [min, mid, max] = [a, b, c].sort((v1, v2) => Number(v1 - v2));
            const { instance: mrng, nextInt, nextBigInt } = fakeRandom();
            const firstUnbiased = Math.ceil(0x40000000 / biasFactor); // selectors below 1 / biasFactor mean bias
            nextInt.mockReturnValueOnce(firstUnbiased + (selectorSeed % (0x40000000 - firstUnbiased)));
            nextBigInt.mockReturnValueOnce(mid);

            // Act
            const arb = new BigIntArbitrary(min, max, true);
            const out = arb.generate(mrng, biasFactor);

            // Assert
            expect(out.value).toBe(mid);
            expect(nextInt).toHaveBeenCalledTimes(1);
            expect(nextInt).toHaveBeenCalledWith(0, 0x3fffffff); // the selector of mode
            expect(nextBigInt).toHaveBeenCalledTimes(1);
            expect(nextBigInt).toHaveBeenCalledWith(min, max);
          },
        ),
      ));

    it('should bias values (1 times over biasFreq) by using one of the ranges from biasNumericRange', async () =>
      await fc.assert(
        fc.property(
          fc.bigInt(),
          fc.bigInt(),
          fc.bigInt(),
          fc.integer({ min: 2 }),
          fc.nat(),
          // Remark:
          // Following biasNumericRange is not fully identical to the onces that would be provided.
          // Range (in this stub) can be larger than the requested one. Not impacting from a unit-test point of view.
          fc.array(
            fc.tuple(fc.bigInt(), fc.bigInt()).map(([a, b]) => (a < b ? { min: a, max: b } : { min: b, max: a })),
            { minLength: 1 },
          ),
          (a, b, c, biasFactor, selectorSeed, ranges) => {
            // Arrange
            const [min, mid, max] = [a, b, c].sort((v1, v2) => Number(v1 - v2));
            const { instance: mrng, nextInt, nextBigInt } = fakeRandom();
            const firstUnbiased = Math.ceil(0x40000000 / biasFactor); // selectors below 1 / biasFactor mean bias
            const rawSelector = selectorSeed % firstUnbiased;
            nextInt.mockReturnValueOnce(rawSelector);
            nextBigInt.mockReturnValueOnce(mid); // Remark: this value will most of the time be outside of requested range
            const biasNumericRange = vi.spyOn(BiasNumericRangeMock, 'biasNumericRange');
            biasNumericRange.mockReturnValueOnce(ranges);
            const buildBiasedBigIntModes = vi.spyOn(BiasedIntegerModesMock, 'buildBiasedBigIntModes');

            // Act
            const arb = new BigIntArbitrary(min, max, true);
            const out = arb.generate(mrng, biasFactor);

            // Assert
            expect(out.value).toBe(mid);
            expect(biasNumericRange).toHaveBeenCalledTimes(1);
            expect(biasNumericRange).toHaveBeenCalledWith(min, max, expect.any(Function));
            expect(buildBiasedBigIntModes).not.toHaveBeenCalled();
            expect(nextInt).toHaveBeenCalledTimes(1);
            expect(nextInt).toHaveBeenCalledWith(0, 0x3fffffff); // the selector of mode
            // the range is derived from the selector received by the biased branch, no other random draw
            const selector = (rawSelector * biasFactor) / 0x40000000;
            const selectedRange = BiasedIntegerModesMock.legacyRangeIndex(selector, ranges.length);
            expect(nextBigInt).toHaveBeenCalledTimes(1);
            expect(nextBigInt).toHaveBeenCalledWith(ranges[selectedRange].min, ranges[selectedRange].max);
            if (selector < 2 / 3) {
              expect(selectedRange).toBe(0); // arbitrary is supposed to prefer the first entry
            }
          },
        ),
      ));

    it('should compute the legacy ranges only once', () => {
      // Arrange
      const { instance: mrng, nextInt, nextBigInt } = fakeRandom();
      nextInt.mockReturnValue(0); // selector of mode leading to bias
      nextBigInt.mockReturnValue(0n);
      const biasNumericRange = vi.spyOn(BiasNumericRangeMock, 'biasNumericRange');

      // Act
      const arb = new BigIntArbitrary(-10n, 100n, true);
      arb.generate(mrng, 2);
      arb.generate(mrng, 3);

      // Assert
      expect(biasNumericRange).toHaveBeenCalledTimes(1);
    });
  });

  describe('canShrinkWithoutContext', () => {
    it('should always tells it can generate values included in the requested range', async () =>
      await fc.assert(
        fc.property(fc.bigInt(), fc.bigInt(), fc.bigInt(), (a, b, c) => {
          // Arrange
          const [min, mid, max] = [a, b, c].sort((v1, v2) => Number(v1 - v2));

          // Act
          const arb = new BigIntArbitrary(min, max);
          const out = arb.canShrinkWithoutContext(mid);

          // Assert
          expect(out).toBe(true);
        }),
      ));

    it('should always reject values outside of the requested range', async () =>
      await fc.assert(
        fc.property(
          fc.bigInt(),
          fc.bigInt(),
          fc.bigInt(),
          fc.constantFrom(...(['lower', 'higher'] as const)),
          (a, b, c, position) => {
            // Arrange
            const s = [a, b, c].sort((v1, v2) => Number(v1 - v2));
            const [min, max, requested] = position === 'lower' ? [s[1], s[2], s[0]] : [s[0], s[1], s[2]];
            fc.pre(requested !== min && requested !== max);

            // Act
            const arb = new BigIntArbitrary(min, max);
            const out = arb.canShrinkWithoutContext(requested);

            // Assert
            expect(out).toBe(false);
          },
        ),
      ));

    it.each`
      requested
      ${'1'}
      ${1}
      ${'1n'}
      ${1.5}
      ${-0}
      ${Number.NaN}
      ${''}
      ${{}}
    `('should always reject non bigint values like $requested', ({ requested }) => {
      // Arrange
      const min = 0n;
      const max = 100n;

      // Act
      const arb = new BigIntArbitrary(min, max);
      const out = arb.canShrinkWithoutContext(requested);

      // Assert
      expect(out).toBe(false);
    });
  });

  describe('shrink', () => {
    it('should always call shrink helper when no context provided', async () =>
      await fc.assert(
        fc.property(fc.bigInt(), fc.bigInt(), fc.bigInt(), (a, b, c) => {
          // Arrange
          const [min, mid, max] = [a, b, c].sort((v1, v2) => Number(v1 - v2));
          const expectedShrinks = nil;
          const shrinkBigInt = vi.spyOn(ShrinkBigIntMock, 'shrinkBigInt');
          shrinkBigInt.mockReturnValueOnce(expectedShrinks);

          // Act
          const arb = new BigIntArbitrary(min, max);
          const shrinks = arb.shrink(mid, undefined);

          // Assert
          expect(shrinks).toBe(expectedShrinks);
          expect(shrinkBigInt).toHaveBeenCalledTimes(1);
          expect(shrinkBigInt).toHaveBeenCalledWith(mid, expect.any(BigInt), true);
        }),
      ));
  });
});

describe('BigIntArbitrary (integration)', () => {
  type Extra = { min: bigint; max: bigint; legacyBias: boolean };
  const extraParameters: fc.Arbitrary<Extra> = fc
    .tuple(fc.bigInt(), fc.bigInt(), fc.boolean())
    .map(([a, b, legacyBias]) => (a < b ? { min: a, max: b, legacyBias } : { min: b, max: a, legacyBias }));

  const isCorrect = (value: bigint, extra: Extra) =>
    typeof value === 'bigint' && extra.min <= value && value <= extra.max;

  const isStrictlySmaller = (v1: bigint, v2: bigint) => {
    const absV1 = v1 < 0n ? -v1 : v1;
    const absV2 = v2 < 0n ? -v2 : v2;
    return absV1 < absV2;
  };

  const bigIntBuilder = (extra: Extra) => new BigIntArbitrary(extra.min, extra.max, extra.legacyBias);

  it('should produce the same values given the same seed', async () => {
    await assertProduceSameValueGivenSameSeed(bigIntBuilder, { extraParameters });
  });

  it('should only produce correct values', async () => {
    await assertProduceCorrectValues(bigIntBuilder, isCorrect, { extraParameters });
  });

  it('should produce values seen as shrinkable without any context', async () => {
    await assertProduceValuesShrinkableWithoutContext(bigIntBuilder, { extraParameters });
  });

  it('should be able to shrink to the same values without initial context', async () => {
    await assertShrinkProducesSameValueWithoutInitialContext(bigIntBuilder, { extraParameters });
  });

  it('should shrink towards strictly smaller values', async () => {
    await assertShrinkProducesStrictlySmallerValue(bigIntBuilder, isStrictlySmaller, { extraParameters });
  });

  describe('shrink', () => {
    it('should build a mirrored version of the shrinking tree if we negate all the values', async () =>
      await fc.assert(
        fc.property(
          fc.bigInt(),
          fc.bigInt({ min: 0n, max: 20n }), // larger trees might be too wide
          fc.bigInt({ min: 0n, max: 20n }),
          (start, o1, o2) => {
            // Arrange
            const min = start;
            const [mid, max] = o1 < o2 ? [min + o1, min + o2] : [min + o2, min + o1];
            const arb = new BigIntArbitrary(min, max);
            const arbNegate = new BigIntArbitrary(-max, -min);

            // Act
            const source = new Value(mid, undefined);
            const sourceNegate = new Value(-mid, undefined);
            const tree = buildShrinkTree(arb, source);
            const treeNegate = buildShrinkTree(arbNegate, sourceNegate);
            const flat: bigint[] = [];
            const flatNegate: bigint[] = [];
            walkTree(tree, (v) => flat.push(v));
            walkTree(treeNegate, (v) => flatNegate.push(-v));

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
          fc.bigInt({ min: 0n }),
          fc.bigInt({ min: 0n, max: 20n }), // larger trees might be too wide
          fc.bigInt({ min: 0n, max: 20n }),
          fc.bigInt({ min: 0n }),
          (start, o1, o2, offset) => {
            // Arrange
            fc.pre(start + o1 + offset <= Number.MAX_SAFE_INTEGER);
            fc.pre(start + o2 + offset <= Number.MAX_SAFE_INTEGER);
            const min = start;
            const [mid, max] = o1 < o2 ? [min + o1, min + o2] : [min + o2, min + o1];
            const arb = new BigIntArbitrary(min, max);
            const arbOffset = new BigIntArbitrary(min + offset, max + offset);

            // Act
            const source = new Value(mid, undefined);
            const sourceOffset = new Value(mid + offset, undefined);
            const tree = buildShrinkTree(arb, source);
            const treeOffset = buildShrinkTree(arbOffset, sourceOffset);
            const flat: bigint[] = [];
            const flatOffset: bigint[] = [];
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
      const arb = new BigIntArbitrary(0n, 10n);
      const source = new Value(8n, undefined);

      // Act
      const tree = buildShrinkTree(arb, source);
      const renderedTree = renderTree(tree).join('\n');

      // Assert
      expect(arb.canShrinkWithoutContext(source.value)).toBe(true);
      //   When there is no more option, the shrinker retry one time with the value
      //   current-1 to check if something that changed outside (another value not itself)
      //   may have changed the situation.
      expect(renderedTree).toMatchInlineSnapshot(`
          "8n
          ├> 0n
          ├> 4n
          |  ├> 2n
          |  |  └> 1n
          |  |     └> 0n
          |  └> 3n
          |     └> 2n
          |        ├> 0n
          |        └> 1n
          |           └> 0n
          ├> 6n
          |  └> 5n
          |     └> 4n
          |        ├> 0n
          |        ├> 2n
          |        |  └> 1n
          |        |     └> 0n
          |        └> 3n
          |           └> 2n
          |              ├> 0n
          |              └> 1n
          |                 └> 0n
          └> 7n
             └> 6n
                ├> 0n
                ├> 3n
                |  └> 2n
                |     └> 1n
                |        └> 0n
                └> 5n
                   └> 4n
                      └> 3n
                         ├> 0n
                         └> 2n
                            └> 1n
                               └> 0n"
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
      const arb = new BigIntArbitrary(10n, 20n);
      const source = new Value(18n, undefined);

      // Act
      const tree = buildShrinkTree(arb, source);
      const renderedTree = renderTree(tree).join('\n');

      // Assert
      expect(arb.canShrinkWithoutContext(source.value)).toBe(true);
      //   As the range [10, 20] and the value 18
      //   are just offset by +10 compared to the first case,
      //   the rendered tree will be offset by 10 too
      expect(renderedTree).toMatchInlineSnapshot(`
          "18n
          ├> 10n
          ├> 14n
          |  ├> 12n
          |  |  └> 11n
          |  |     └> 10n
          |  └> 13n
          |     └> 12n
          |        ├> 10n
          |        └> 11n
          |           └> 10n
          ├> 16n
          |  └> 15n
          |     └> 14n
          |        ├> 10n
          |        ├> 12n
          |        |  └> 11n
          |        |     └> 10n
          |        └> 13n
          |           └> 12n
          |              ├> 10n
          |              └> 11n
          |                 └> 10n
          └> 17n
             └> 16n
                ├> 10n
                ├> 13n
                |  └> 12n
                |     └> 11n
                |        └> 10n
                └> 15n
                   └> 14n
                      └> 13n
                         ├> 10n
                         └> 12n
                            └> 11n
                               └> 10n"
        `);
    });

    it('should shrink strictly negative value for negative range including zero', () => {
      // Arrange
      const arb = new BigIntArbitrary(-10n, 0n);
      const source = new Value(-8n, undefined);

      // Act
      const tree = buildShrinkTree(arb, source);
      const renderedTree = renderTree(tree).join('\n');

      // Assert
      expect(arb.canShrinkWithoutContext(source.value)).toBe(true);
      //   As the range [-10, 0] and the value -8
      //   are the opposite of first case, the rendered tree will be the same except
      //   it contains opposite values
      expect(renderedTree).toMatchInlineSnapshot(`
          "-8n
          ├> 0n
          ├> -4n
          |  ├> -2n
          |  |  └> -1n
          |  |     └> 0n
          |  └> -3n
          |     └> -2n
          |        ├> 0n
          |        └> -1n
          |           └> 0n
          ├> -6n
          |  └> -5n
          |     └> -4n
          |        ├> 0n
          |        ├> -2n
          |        |  └> -1n
          |        |     └> 0n
          |        └> -3n
          |           └> -2n
          |              ├> 0n
          |              └> -1n
          |                 └> 0n
          └> -7n
             └> -6n
                ├> 0n
                ├> -3n
                |  └> -2n
                |     └> -1n
                |        └> 0n
                └> -5n
                   └> -4n
                      └> -3n
                         ├> 0n
                         └> -2n
                            └> -1n
                               └> 0n"
        `);
    });
  });
});
