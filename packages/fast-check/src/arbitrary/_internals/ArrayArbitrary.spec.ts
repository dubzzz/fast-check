import { describe, it, expect, vi } from 'vitest';
import { nil } from '../../utils/iterator.js';
import * as fc from 'fast-check';
import { mersenne } from 'pure-rand/generator/mersenne';

import { ArrayArbitrary } from './ArrayArbitrary.js';
import { Value } from '../../check/arbitrary/definition/Value.js';
import { MaxLengthUpperBound } from './helpers/MaxLengthFromMinLength.js';
import type { CustomSet } from './interfaces/CustomSet.js';
import { cloneMethod, hasCloneMethod } from '../../check/symbols.js';
import { Arbitrary } from '../../check/arbitrary/definition/Arbitrary.js';
import { Random } from '../../random/generator/Random.js';

import * as IntegerMock from '../integer.js';
import { CustomEqualSet } from './helpers/CustomEqualSet.js';
import { fakeArbitrary, FakeIntegerArbitrary } from '../__test-helpers__/ArbitraryHelpers.js';
import { fakeRandom } from '../__test-helpers__/RandomHelpers.js';
import { buildShrinkTree, walkTree } from '../__test-helpers__/ShrinkTree.js';
import * as DepthContextMock from './helpers/DepthContext.js';
import { declareCleaningHooksForSpies } from '../__test-helpers__/SpyCleaner.js';

describe('ArrayArbitrary', () => {
  declareCleaningHooksForSpies();

  describe('generate', () => {
    it('should concat all the generated values together when no set constraints ', async () => {
      await fc.assert(
        fc.property(
          fc.array(fc.tuple(fc.anything(), fc.anything())),
          fc.nat(),
          fc.nat(MaxLengthUpperBound),
          fc.nat(MaxLengthUpperBound),
          fc.anything(),
          (generatedValues, seed, aLength, bLength, integerContext) => {
            // Arrange
            const { acceptedValues, instance, generate } = prepareSetBuilderData(generatedValues, false);
            const { minLength, maxGeneratedLength, maxLength } = extractLengths(seed, aLength, bLength, acceptedValues);
            const { instance: integerInstance, generate: generateInteger } = fakeArbitrary();
            generateInteger.mockReturnValue(new Value(acceptedValues.size, integerContext));
            const integer = vi.spyOn(IntegerMock, 'integer');
            integer.mockReturnValue(integerInstance);
            const { instance: mrng } = fakeRandom();

            // Act
            const arb = new ArrayArbitrary(
              instance,
              minLength,
              maxGeneratedLength,
              maxLength,
              undefined,
              0,
              undefined,
              [],
            );
            const g = arb.generate(mrng, undefined);

            // Assert
            expect(g.hasToBeCloned).toBe(false);
            expect(g.value).toEqual([...acceptedValues].map((v) => v.value));
            expect(integer).toHaveBeenCalledTimes(1);
            expect(integer).toHaveBeenCalledWith({ min: minLength, max: maxGeneratedLength });
            expect(generateInteger).toHaveBeenCalledTimes(1);
            expect(generateInteger).toHaveBeenCalledWith(mrng, undefined);
            expect(generate).toHaveBeenCalledTimes(acceptedValues.size);
            for (const call of generate.mock.calls) {
              expect(call).toEqual([mrng, undefined]);
            }
          },
        ),
      );
    });

    it("should not concat all the values together in case they don't follow set contraints", async () => {
      await fc.assert(
        fc.property(
          fc.array(fc.tuple(fc.anything(), fc.anything(), fc.boolean())),
          fc.nat(),
          fc.nat(MaxLengthUpperBound),
          fc.nat(MaxLengthUpperBound),
          fc.anything(),
          (generatedValues, seed, aLength, bLength, integerContext) => {
            // Arrange
            const { acceptedValues, instance, generate, setBuilder } = prepareSetBuilderData(generatedValues, false);
            const { minLength, maxGeneratedLength, maxLength } = extractLengths(seed, aLength, bLength, acceptedValues);
            const { instance: integerInstance, generate: generateInteger } = fakeArbitrary();
            generateInteger.mockReturnValue(new Value(acceptedValues.size, integerContext));
            const integer = vi.spyOn(IntegerMock, 'integer');
            integer.mockReturnValue(integerInstance);
            const { instance: mrng } = fakeRandom();

            // Act
            const arb = new ArrayArbitrary(
              instance,
              minLength,
              maxGeneratedLength,
              maxLength,
              undefined,
              0,
              setBuilder,
              [],
            );
            const g = arb.generate(mrng, undefined);

            // Assert
            expect(g.hasToBeCloned).toBe(false);
            // In the case of set the generated value might be smaller
            // The generator is allowed to stop whenever it considers at already tried to many times (maxGeneratedLength times)
            expect(g.value).toEqual([...acceptedValues].map((v) => v.value).slice(0, g.value.length));
            expect(integer).toHaveBeenCalledTimes(1);
            expect(integer).toHaveBeenCalledWith({ min: minLength, max: maxGeneratedLength });
            expect(generateInteger).toHaveBeenCalledTimes(1);
            expect(generateInteger).toHaveBeenCalledWith(mrng, undefined);
            expect(setBuilder).toHaveBeenCalledTimes(1);
            for (const call of generate.mock.calls) {
              expect(call).toEqual([mrng, undefined]);
            }
          },
        ),
      );
    });

    it("should always pass bias to values' arbitrary when minLength equals maxGeneratedLength", async () => {
      await fc.assert(
        fc.property(
          fc.array(fc.tuple(fc.anything(), fc.anything(), fc.boolean())),
          fc.nat(),
          fc.nat(MaxLengthUpperBound),
          fc.anything(),
          fc.integer({ min: 2 }),
          fc.boolean(),
          (generatedValues, seed, aLength, integerContext, biasFactor, withSetBuilder) => {
            // Arrange
            const { acceptedValues, instance, setBuilder, generate } = prepareSetBuilderData(
              generatedValues,
              !withSetBuilder,
            );
            const { minLength, maxLength } = extractLengths(seed, aLength, aLength, acceptedValues);
            const { instance: integerInstance, generate: generateInteger } = fakeArbitrary();
            generateInteger.mockReturnValue(new Value(minLength, integerContext));
            const integer = vi.spyOn(IntegerMock, 'integer');
            integer.mockReturnValue(integerInstance);
            const { instance: mrng } = fakeRandom();

            // Act
            const arb = new ArrayArbitrary(
              instance,
              minLength,
              minLength,
              maxLength,
              undefined,
              0,
              withSetBuilder ? setBuilder : undefined,
              [],
            );
            const g = arb.generate(mrng, biasFactor);

            // Assert
            expect(g.hasToBeCloned).toBe(false);
            if (!withSetBuilder) {
              // In the case of set the generated value might be smaller
              // The generator is allowed to stop whenever it considers at already tried to many times (maxGeneratedLength times)
              expect(g.value).toEqual([...acceptedValues].map((v) => v.value).slice(0, minLength));
            } else {
              expect(g.value).toEqual(
                [...acceptedValues].map((v) => v.value).slice(0, Math.min(g.value.length, minLength)),
              );
            }
            expect(integer).toHaveBeenCalledTimes(1);
            expect(integer).toHaveBeenCalledWith({ min: minLength, max: minLength });
            expect(generateInteger).toHaveBeenCalledTimes(1);
            expect(generateInteger).toHaveBeenCalledWith(mrng, undefined); // no need to bias it
            expect(setBuilder).toHaveBeenCalledTimes(withSetBuilder ? 1 : 0);
            expect(generate.mock.calls.length).toBeGreaterThanOrEqual(minLength);
            for (const call of generate.mock.calls) {
              expect(call).toEqual([mrng, biasFactor]); // but bias all sub-values
            }
          },
        ),
      );
    });

    it('should bias depth the same way for any child and reset it at the end', async () => {
      await fc.assert(
        fc.property(
          fc.array(fc.tuple(fc.anything(), fc.anything(), fc.boolean())),
          fc.nat(),
          fc.nat(MaxLengthUpperBound),
          fc.nat(MaxLengthUpperBound),
          fc.anything(),
          fc.integer({ min: 2 }),
          fc.boolean(),
          (generatedValues, seed, aLength, bLength, integerContext, biasFactor, withSetBuilder) => {
            // Arrange
            const getDepthContextFor = vi.spyOn(DepthContextMock, 'getDepthContextFor');
            const depthContext = { depth: 0 };
            getDepthContextFor.mockReturnValue(depthContext);
            const seenDepths = new Set<number>();
            const { acceptedValues, instance, generate, setBuilder } = prepareSetBuilderData(
              generatedValues,
              !withSetBuilder,
              () => {
                seenDepths.add(depthContext.depth);
              },
            );
            const { minLength, maxGeneratedLength, maxLength } = extractLengths(seed, aLength, bLength, acceptedValues);
            const { instance: integerInstance, generate: generateInteger } = fakeArbitrary();
            generateInteger.mockReturnValue(new Value(minLength, integerContext));
            const integer = vi.spyOn(IntegerMock, 'integer');
            integer.mockReturnValue(integerInstance);
            const { instance: mrng } = fakeRandom();

            // Act
            const arb = new ArrayArbitrary(
              instance,
              minLength,
              maxGeneratedLength,
              maxLength,
              undefined,
              0,
              withSetBuilder ? setBuilder : undefined,
              [],
            );
            arb.generate(mrng, biasFactor);

            // Assert
            expect(getDepthContextFor).toHaveBeenCalledTimes(1); // only array calls it in the test
            expect(depthContext.depth).toBe(0); // properly reset
            if (generate.mock.calls.length !== 0) {
              expect([...seenDepths]).toHaveLength(1); // always called with same depth
            } else {
              expect([...seenDepths]).toHaveLength(0); // never called on items
            }
          },
        ),
      );
    });

    it('should fallback to arrays of minimal length when the depth benefit applies', async () => {
      await fc.assert(
        fc.property(
          fc.integer({ min: 1, max: 1000 }),
          fc.constantFrom(0.5, 1, 2),
          fc.option(fc.integer({ min: 2 }), { nil: undefined }),
          (depth, depthBias, biasFactor) => {
            // Arrange
            const expectedDepthBenefit = Math.floor(Math.pow(1 + depthBias, depth)) - 1;
            fc.pre(expectedDepthBenefit > 0);
            const getDepthContextFor = vi.spyOn(DepthContextMock, 'getDepthContextFor');
            const depthContext = { depth };
            getDepthContextFor.mockReturnValue(depthContext);
            const { instance, generate } = fakeArbitrary();
            const { instance: integerInstance, generate: generateInteger } = fakeArbitrary();
            const integer = vi.spyOn(IntegerMock, 'integer');
            integer.mockReturnValue(integerInstance);
            const { instance: mrng, nextInt } = fakeRandom();
            nextInt.mockReturnValueOnce(1); // any value != 0 implies minimal length

            // Act
            const arb = new ArrayArbitrary(instance, 0, 10, 100, undefined, depthBias, undefined, []);
            const g = arb.generate(mrng, biasFactor);

            // Assert
            expect(g.value).toEqual([]); // minLength=0 implies empty array
            expect(nextInt).toHaveBeenCalledTimes(1);
            expect(nextInt).toHaveBeenCalledWith(0, Math.min(expectedDepthBenefit, Number.MAX_SAFE_INTEGER));
            expect(generateInteger).not.toHaveBeenCalled(); // no need to generate any length
            expect(generate).not.toHaveBeenCalled(); // no need to generate any item
          },
        ),
      );
    });

    it('should not fallback to arrays of minimal length when the depth benefit does not apply', async () => {
      await fc.assert(
        fc.property(
          fc.integer({ min: 1, max: 1000 }),
          fc.constantFrom(0, 0.5, 1, 2),
          fc.anything(),
          (depth, depthBias, integerContext) => {
            // Arrange
            const expectedDepthBenefit = Math.floor(Math.pow(1 + depthBias, depth)) - 1;
            const getDepthContextFor = vi.spyOn(DepthContextMock, 'getDepthContextFor');
            const depthContext = { depth };
            getDepthContextFor.mockReturnValue(depthContext);
            const { instance, generate } = fakeArbitrary();
            generate.mockReturnValue(new Value('a', undefined));
            const { instance: integerInstance, generate: generateInteger } = fakeArbitrary();
            generateInteger.mockReturnValue(new Value(1, integerContext));
            const integer = vi.spyOn(IntegerMock, 'integer');
            integer.mockReturnValue(integerInstance);
            const { instance: mrng, nextInt } = fakeRandom();
            nextInt.mockReturnValueOnce(0); // 0 implies usual generation process

            // Act
            const arb = new ArrayArbitrary(instance, 0, 10, 100, undefined, depthBias, undefined, []);
            const g = arb.generate(mrng, undefined);

            // Assert
            expect(g.value).toEqual(['a']); // came from the usual generation process
            if (expectedDepthBenefit > 0) {
              expect(nextInt).toHaveBeenCalledTimes(1);
              expect(nextInt).toHaveBeenCalledWith(0, Math.min(expectedDepthBenefit, Number.MAX_SAFE_INTEGER));
            } else {
              expect(nextInt).not.toHaveBeenCalled(); // no draw when no benefit
            }
            expect(generateInteger).toHaveBeenCalledTimes(1);
            expect(generateInteger).toHaveBeenCalledWith(mrng, undefined);
          },
        ),
      );
    });

    it('should produce a cloneable instance if provided one cloneable underlying', () => {
      // Arrange
      const { instance, generate } = fakeArbitrary<string[]>();
      generate
        .mockReturnValueOnce(new Value(['a'], undefined))
        .mockReturnValueOnce(new Value(Object.defineProperty(['b'], cloneMethod, { value: vi.fn() }), undefined))
        .mockReturnValueOnce(new Value(['c'], undefined))
        .mockReturnValueOnce(new Value(['d'], undefined));
      const { instance: integerInstance, generate: generateInteger } = fakeArbitrary();
      generateInteger.mockReturnValue(new Value(4, undefined));
      const integer = vi.spyOn(IntegerMock, 'integer');
      integer.mockReturnValue(integerInstance);
      const { instance: mrng } = fakeRandom();

      // Act
      const arb = new ArrayArbitrary(instance, 0, 10, 100, undefined, 0, undefined, []);
      const g = arb.generate(mrng, undefined);

      // Assert
      expect(g.hasToBeCloned).toBe(true);
      expect(hasCloneMethod(g.value)).toBe(true);
      expect(g.value_).not.toEqual([['a'], ['b'], ['c'], ['d']]); // 2nd item is not just ['b']
      expect(g.value_.map((v) => [...v])).toEqual([['a'], ['b'], ['c'], ['d']]);
    });

    it('should not clone cloneable on generate', () => {
      // Arrange
      const cloneMethodImpl = vi.fn();
      const { instance, generate } = fakeArbitrary<string[]>();
      generate
        .mockReturnValueOnce(new Value(['a'], undefined))
        .mockReturnValueOnce(
          new Value(Object.defineProperty(['b'], cloneMethod, { value: cloneMethodImpl }), undefined),
        )
        .mockReturnValueOnce(new Value(['c'], undefined))
        .mockReturnValueOnce(new Value(['d'], undefined));
      const { instance: integerInstance, generate: generateInteger } = fakeArbitrary();
      generateInteger.mockReturnValue(new Value(4, undefined));
      const integer = vi.spyOn(IntegerMock, 'integer');
      integer.mockReturnValue(integerInstance);
      const { instance: mrng } = fakeRandom();

      // Act
      const arb = new ArrayArbitrary(instance, 0, 10, 100, undefined, 0, undefined, []);
      const g = arb.generate(mrng, undefined);

      // Assert
      expect(cloneMethodImpl).not.toHaveBeenCalled();
      // oxlint-disable-next-line no-unused-expressions
      g.value; // not calling clone as this is the first access
      expect(cloneMethodImpl).not.toHaveBeenCalled();
      // oxlint-disable-next-line no-unused-expressions
      g.value; // calling clone as this is the second access
      expect(cloneMethodImpl).toHaveBeenCalledTimes(1);
      // oxlint-disable-next-line no-unused-expressions
      g.value; // calling clone (again) as this is the third access
      expect(cloneMethodImpl).toHaveBeenCalledTimes(2);
      // oxlint-disable-next-line no-unused-expressions
      g.value_; // not calling clone as we access value_ not value
      expect(cloneMethodImpl).toHaveBeenCalledTimes(2);
    });
  });

  describe('canShrinkWithoutContext', () => {
    it('should reject any array not matching the requirements on length', async () => {
      await fc.assert(
        fc.property(
          fc.array(fc.anything()),
          fc.boolean(),
          fc.nat(MaxLengthUpperBound),
          fc.nat(MaxLengthUpperBound),
          fc.nat(MaxLengthUpperBound),
          (value, withSetBuilder, aLength, bLength, cLength) => {
            // Arrange
            const [minLength, maxGeneratedLength, maxLength] = [aLength, bLength, cLength].sort((a, b) => a - b);
            fc.pre(value.length < minLength || value.length > maxLength);
            const { instance, canShrinkWithoutContext } = fakeArbitrary();
            const data: any[] = [];
            const customSet: CustomSet<Value<any>> = {
              size: () => data.length,
              getData: () => data,
              tryAdd: (vTest) => {
                data.push(vTest.value_);
                return true;
              },
            };
            const setBuilder = vi.fn();
            setBuilder.mockReturnValue(customSet);

            // Act
            const arb = new ArrayArbitrary(
              instance,
              minLength,
              maxGeneratedLength,
              maxLength,
              undefined,
              0,
              withSetBuilder ? setBuilder : undefined,
              [],
            );
            const out = arb.canShrinkWithoutContext(value);

            // Assert
            expect(out).toBe(false);
            expect(canShrinkWithoutContext).not.toHaveBeenCalled();
            expect(setBuilder).not.toHaveBeenCalled();
          },
        ),
      );
    });

    it('should reject any array with at least one entry rejected by the sub-arbitrary', async () => {
      await fc.assert(
        fc.property(
          fc.uniqueArray(fc.tuple(fc.anything(), fc.boolean()), {
            minLength: 1,
            selector: (v) => v[0],
            comparator: 'SameValue',
          }),
          fc.boolean(),
          fc.nat(MaxLengthUpperBound),
          fc.nat(MaxLengthUpperBound),
          fc.nat(MaxLengthUpperBound),
          (value, withSetBuilder, offsetMin, offsetMax, maxGeneratedLength) => {
            // Arrange
            fc.pre(value.some((v) => !v[1]));
            const minLength = Math.min(Math.max(0, value.length - offsetMin), maxGeneratedLength);
            const maxLength = Math.max(Math.min(MaxLengthUpperBound, value.length + offsetMax), maxGeneratedLength);
            const { instance, canShrinkWithoutContext } = fakeArbitrary();
            canShrinkWithoutContext.mockImplementation(
              (vTest): vTest is any => value.find((v) => Object.is(v[0], vTest))![1],
            );
            const data: any[] = [];
            const customSet: CustomSet<Value<any>> = {
              size: () => data.length,
              getData: () => data,
              tryAdd: (vTest) => {
                data.push(vTest.value_);
                return true;
              },
            };
            const setBuilder = vi.fn();
            setBuilder.mockReturnValue(customSet);

            // Act
            const arb = new ArrayArbitrary(
              instance,
              minLength,
              maxGeneratedLength,
              maxLength,
              undefined,
              0,
              withSetBuilder ? setBuilder : undefined,
              [],
            );
            const out = arb.canShrinkWithoutContext(value.map((v) => v[0]));

            // Assert
            expect(out).toBe(false);
            expect(canShrinkWithoutContext).toHaveBeenCalled();
          },
        ),
      );
    });

    it('should reject any array not matching requirements for set constraints', async () => {
      await fc.assert(
        fc.property(
          fc.uniqueArray(fc.tuple(fc.anything(), fc.boolean()), {
            minLength: 1,
            selector: (v) => v[0],
            comparator: 'SameValue',
          }),
          fc.nat(MaxLengthUpperBound),
          fc.nat(MaxLengthUpperBound),
          fc.nat(MaxLengthUpperBound),
          (value, offsetMin, offsetMax, maxGeneratedLength) => {
            // Arrange
            fc.pre(value.some((v) => !v[1]));
            const minLength = Math.min(Math.max(0, value.length - offsetMin), maxGeneratedLength);
            const maxLength = Math.max(Math.min(MaxLengthUpperBound, value.length + offsetMax), maxGeneratedLength);
            const { instance, canShrinkWithoutContext } = fakeArbitrary();
            canShrinkWithoutContext.mockReturnValue(true);
            const data: any[] = [];
            const customSet: CustomSet<Value<any>> = {
              size: () => data.length,
              getData: () => data,
              tryAdd: (vTest) => {
                if (value.find((v) => Object.is(v[0], vTest.value_))![1]) {
                  data.push(vTest.value_);
                  return true;
                }
                return false;
              },
            };
            const setBuilder = vi.fn();
            setBuilder.mockReturnValue(customSet);

            // Act
            const arb = new ArrayArbitrary(
              instance,
              minLength,
              maxGeneratedLength,
              maxLength,
              undefined,
              0,
              setBuilder,
              [],
            );
            const out = arb.canShrinkWithoutContext(value.map((v) => v[0]));

            // Assert
            expect(out).toBe(false);
            expect(canShrinkWithoutContext).toHaveBeenCalled();
            expect(setBuilder).toHaveBeenCalled();
          },
        ),
      );
    });

    it('should reject any sparse array', async () => {
      await fc.assert(
        fc.property(
          fc.sparseArray(fc.anything()),
          fc.boolean(),
          fc.nat(MaxLengthUpperBound),
          fc.nat(MaxLengthUpperBound),
          fc.nat(MaxLengthUpperBound),
          (value, withSetBuilder, offsetMin, offsetMax, maxGeneratedLength) => {
            // Arrange
            fc.pre(value.length !== Object.keys(value).length);
            const minLength = Math.min(Math.max(0, value.length - offsetMin), maxGeneratedLength);
            const maxLength = Math.max(Math.min(MaxLengthUpperBound, value.length + offsetMax), maxGeneratedLength);
            const { instance, canShrinkWithoutContext } = fakeArbitrary();
            canShrinkWithoutContext.mockReturnValue(true);
            const data: any[] = [];
            const customSet: CustomSet<Value<any>> = {
              size: () => data.length,
              getData: () => data,
              tryAdd: (vTest) => {
                data.push(vTest.value_);
                return true;
              },
            };
            const setBuilder = vi.fn();
            setBuilder.mockReturnValue(customSet);

            // Act
            const arb = new ArrayArbitrary(
              instance,
              minLength,
              maxGeneratedLength,
              maxLength,
              undefined,
              0,
              withSetBuilder ? setBuilder : undefined,
              [],
            );
            const out = arb.canShrinkWithoutContext(value);

            // Assert
            expect(out).toBe(false);
          },
        ),
      );
    });

    it('should accept all other arrays', async () => {
      await fc.assert(
        fc.property(
          fc.array(fc.anything()),
          fc.boolean(),
          fc.nat(MaxLengthUpperBound),
          fc.nat(MaxLengthUpperBound),
          fc.nat(MaxLengthUpperBound),
          (value, withSetBuilder, offsetMin, offsetMax, maxGeneratedLength) => {
            // Arrange
            const minLength = Math.min(Math.max(0, value.length - offsetMin), maxGeneratedLength);
            const maxLength = Math.max(Math.min(MaxLengthUpperBound, value.length + offsetMax), maxGeneratedLength);
            const { instance, canShrinkWithoutContext } = fakeArbitrary();
            canShrinkWithoutContext.mockReturnValue(true);
            const data: any[] = [];
            const customSet: CustomSet<Value<any>> = {
              size: () => data.length,
              getData: () => data,
              tryAdd: (vTest) => {
                data.push(vTest.value_);
                return true;
              },
            };
            const setBuilder = vi.fn();
            setBuilder.mockReturnValue(customSet);

            // Act
            const arb = new ArrayArbitrary(
              instance,
              minLength,
              maxGeneratedLength,
              maxLength,
              undefined,
              0,
              withSetBuilder ? setBuilder : undefined,
              [],
            );
            const out = arb.canShrinkWithoutContext(value);

            // Assert
            expect(out).toBe(true);
          },
        ),
      );
    });
  });
});

describe('ArrayArbitrary (integration)', () => {
  it('should not propose twice the same array when removing items in runs of equal items', () => {
    // Arrange
    const { instance: itemArb, shrink: itemShrink } = fakeArbitrary<number>();
    itemShrink.mockReturnValue(nil);
    const arb = new ArrayArbitrary(itemArb, 0, 10, 10, undefined, 0, undefined, []);

    // Act
    const shrinks = [...arb.shrink([0, 0, 0, 1, 1], undefined)].map((v) => v.value);

    // Assert
    // Keeping the first 0 then removing the next 2 (or 1) items gives the same array as removing the 2 (or 1) first
    // items, so it is not proposed again; same when keeping [0,0] then removing one item, or [0,0,0,1] then the last 1
    expect(shrinks).toEqual([[], [0, 1, 1], [0, 0, 1, 1], [0], [0, 0], [0, 0, 0], [0, 0, 0, 1]]);
  });

  it('should not propose twice the same array when removing a single item', async () => {
    await fc.assert(
      fc.property(
        fc.array(fc.nat(2), { maxLength: 15 }),
        fc.nat(),
        fc.array(fc.nat(), { maxLength: 5 }),
        (rawValue, minLengthSeed, path) => {
          // Arrange
          const minLength = minLengthSeed % (rawValue.length + 1);
          const arb = new ArrayArbitrary(
            new FakeIntegerArbitrary(0, 2),
            minLength,
            15,
            15,
            undefined,
            0,
            undefined,
            [],
          );
          const value = shrinkAlongPath(arb, new Value(rawValue, undefined), path);

          // Act
          const shrinks = [...arb.shrink(value.value, value.context)].map((v) => v.value);

          // Assert
          const shrinksWithOneItemLess = shrinks
            .filter((s) => s.length === value.value.length - 1)
            .map((s) => JSON.stringify(s));
          expect(shrinksWithOneItemLess).toEqual([...new Set(shrinksWithOneItemLess)]);
        },
      ),
    );
  });

  it('should not propose again the removal of an item when shrinking it into a duplicate', async () => {
    await fc.assert(
      fc.property(
        fc.uniqueArray(fc.nat(20), { comparator: (a, b) => Math.abs(a - b) <= 1, maxLength: 8 }),
        fc.nat(),
        fc.array(fc.nat(), { maxLength: 5 }),
        (rawValue, minLengthSeed, path) => {
          // Arrange
          const minLength = minLengthSeed % (rawValue.length + 1);
          const setBuilder = () => new CustomEqualSet<Value<number>>((a, b) => Math.abs(a.value_ - b.value_) <= 1);
          const arb = new ArrayArbitrary(
            new FakeIntegerArbitrary(0, 20),
            minLength,
            8,
            8,
            undefined,
            0,
            setBuilder,
            [],
          );
          // As done by uniqueArray: dropping duplicated items may go below minLength
          const filteredArb = arb.filter((v) => v.length >= minLength);
          const value = shrinkAlongPath(filteredArb, new Value(rawValue, undefined), path);

          // Act
          const shrinks = [...filteredArb.shrink(value.value, value.context)].map((v) => JSON.stringify(v.value));

          // Assert
          // Shrinking the item at index into a duplicate of another item may give value without this item: already
          // proposed when removing this item (as long as it does not go below minLength)
          for (let index = 0; value.value.length - index > minLength; ++index) {
            const withoutItem = JSON.stringify([...value.value.slice(0, index), ...value.value.slice(index + 1)]);
            expect(shrinks.filter((s) => s === withoutItem)).toHaveLength(1);
          }
        },
      ),
    );
  });

  it('should not re-use twice the same instance of cloneable', () => {
    // Arrange
    const alreadySeenCloneable = new Set<unknown>();
    const mrng = new Random(mersenne(0));
    const arb = new ArrayArbitrary(new CloneableArbitrary(), 0, 5, 100, undefined, 0, undefined, []); // 0 to 5 generated items

    // Act
    let g = arb.generate(mrng, undefined);
    while (g.value.length !== 3) {
      // 3 allows to shrink something large enough but not too large
      // walking through the tree when >3 takes much longer
      g = arb.generate(mrng, undefined);
    }
    const treeA = buildShrinkTree(arb, g);
    const treeB = buildShrinkTree(arb, g);

    // Assert
    walkTree(treeA, (cloneable) => {
      expect(alreadySeenCloneable.has(cloneable)).toBe(false);
      alreadySeenCloneable.add(cloneable);
      for (const subCloneable of cloneable) {
        expect(alreadySeenCloneable.has(subCloneable)).toBe(false);
        alreadySeenCloneable.add(subCloneable);
      }
    });
    walkTree(treeB, (cloneable) => {
      expect(alreadySeenCloneable.has(cloneable)).toBe(false);
      alreadySeenCloneable.add(cloneable);
      for (const subCloneable of cloneable) {
        expect(alreadySeenCloneable.has(subCloneable)).toBe(false);
        alreadySeenCloneable.add(subCloneable);
      }
    });
  });
});

// Helpers

function prepareSetBuilderData(
  generatedValues: [value: any, context: any, rejected?: boolean][],
  acceptAll: boolean,
  onGenerateHook?: () => void,
) {
  const acceptedValues = new Set<Value<any>>();
  const { instance, generate } = fakeArbitrary();
  for (const v of generatedValues) {
    const value = new Value(v[0], v[1]);
    const rejected = v[2];
    if (!rejected || acceptAll) {
      acceptedValues.add(value);
    }
    generate.mockImplementationOnce(() => {
      if (onGenerateHook !== undefined) {
        onGenerateHook();
      }
      return value;
    });
  }
  const data: any[] = [];
  const customSet: CustomSet<Value<any>> = {
    size: () => data.length,
    getData: () => data,
    tryAdd: (value) => {
      if (acceptedValues.has(value)) {
        data.push(value);
        return true;
      }
      return false;
    },
  };
  const setBuilder = vi.fn();
  setBuilder.mockReturnValue(customSet);
  return { acceptedValues, instance, generate, setBuilder };
}

function shrinkAlongPath<T>(arb: Arbitrary<T>, value: Value<T>, path: number[]): Value<T> {
  let current = value;
  for (const index of path) {
    const shrinks = [...arb.shrink(current.value, current.context)];
    if (shrinks.length === 0) {
      return current;
    }
    current = shrinks[index % shrinks.length];
  }
  return current;
}

function extractLengths(minLengthSeed: number, aLength: number, bLength: number, acceptedValues: Set<unknown>) {
  const minLength = minLengthSeed % (acceptedValues.size || 1);
  const [maxGeneratedLength, maxLength] = aLength < bLength ? [aLength, bLength] : [bLength, aLength];
  fc.pre(maxGeneratedLength >= acceptedValues.size);
  return { minLength, maxGeneratedLength, maxLength };
}

class CloneableArbitrary extends Arbitrary<number[]> {
  private instance() {
    return Object.defineProperty([], cloneMethod, { value: () => this.instance() });
  }
  generate(_mrng: Random): Value<number[]> {
    return new Value(this.instance(), { shrunkOnce: false });
  }
  canShrinkWithoutContext(_value: unknown): _value is number[] {
    throw new Error('No call expected in that scenario');
  }
  shrink(value: number[], context?: unknown): IteratorObject<Value<number[]>> {
    if (typeof context !== 'object' || context === null || !('shrunkOnce' in context)) {
      throw new Error('Invalid context for CloneableArbitrary');
    }
    const safeContext = context as { shrunkOnce: boolean };
    if (safeContext.shrunkOnce) {
      return nil;
    }
    return Iterator.from([new Value(this.instance(), { shrunkOnce: true })]);
  }
}
