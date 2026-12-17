import { describe, it, expect, vi } from 'vitest';
import { nil } from '../../utils/iterator.js';
import * as fc from 'fast-check';
import { mersenne } from 'pure-rand/generator/mersenne';

import { ArrayArbitrary } from './ArrayArbitrary.js';
import { Value } from '../../check/arbitrary/definition/Value.js';
import { MaxLengthUpperBound } from './helpers/MaxLengthFromMinLength.js';
import type { CustomSet } from './interfaces/CustomSet.js';
import { SameValueSet } from './helpers/SameValueSet.js';
import { cloneMethod, hasCloneMethod } from '../../check/symbols.js';
import { Arbitrary } from '../../check/arbitrary/definition/Arbitrary.js';
import { Random } from '../../random/generator/Random.js';

import * as IntegerMock from '../integer.js';
import { fakeArbitrary } from '../__test-helpers__/ArbitraryHelpers.js';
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

  describe('shrink', () => {
    it('should try all items at their first shrunk value after shorter arrays and before items one by one', () => {
      // Arrange
      const { instance } = fakeHalvingArbitrary();
      const arb = new ArrayArbitrary(instance, 0, 10, 100, undefined, 0, undefined, []);

      // Act
      const shrinks = [...arb.shrink([3, 5, 7], undefined)].map((v) => v.value);

      // Assert
      expect(shrinks.slice(0, 4)).toEqual([
        [], // shorter arrays...
        [5, 7],
        [1, 2, 3], // ...then all items at once...
        [1, 5, 7], // ...then items one by one
      ]);
    });

    it('should try all items at once a single time when shrinking a value for the first time', () => {
      // Arrange
      const value = [3, 5, 7, 9];
      const { instance } = fakeHalvingArbitrary();
      const arb = new ArrayArbitrary(instance, 0, 10, 100, undefined, 0, undefined, []);

      // Act
      const shrinks = [...arb.shrink(value, undefined)].map((v) => v.value);

      // Assert
      expect(shrinks.filter((s) => numChangedItems(value, s) >= 2)).toEqual([[1, 2, 3, 4]]);
    });

    it('should not try all items at once when shrinking an already shrunk value', () => {
      // Arrange
      const { instance } = fakeHalvingArbitrary();
      const arb = new ArrayArbitrary(instance, 0, 10, 100, undefined, 0, undefined, []);
      const firstShrinks = [...arb.shrink([3, 5, 7, 9], undefined)];

      // Act / Assert
      for (const shrunk of firstShrinks) {
        const shrinks = [...arb.shrink(shrunk.value, shrunk.context)].map((v) => v.value);
        expect(shrinks.filter((s) => numChangedItems(shrunk.value, s) >= 2)).toEqual([]);
      }
    });

    it('should not try all items at once when it would produce the value itself', () => {
      // Arrange
      const { instance } = fakeHalvingArbitrary();
      const arb = new ArrayArbitrary(instance, 0, 10, 100, undefined, 0, undefined, []);

      // Act
      const shrinks = [...arb.shrink([0, 0, 0], undefined)].map((v) => v.value);

      // Assert
      expect(shrinks).not.toContainEqual([0, 0, 0]);
    });

    it('should not try all items at once when only one item can be shrunk', () => {
      // Arrange
      const { instance } = fakeHalvingArbitrary();
      const arb = new ArrayArbitrary(instance, 0, 10, 100, undefined, 0, undefined, []);

      // Act
      const shrinks = [...arb.shrink([0, 5, 0], undefined)].map((v) => v.value);

      // Assert
      expect(shrinks.filter((s) => s.length === 3 && s[1] === 2)).toEqual([[0, 2, 0]]); // only produced by shrinking the 5
    });

    it('should keep the items having nothing to shrink when trying all items at once', () => {
      // Arrange
      const { instance } = fakeHalvingArbitrary();
      const arb = new ArrayArbitrary(instance, 0, 10, 100, undefined, 0, undefined, []);

      // Act
      const shrinks = [...arb.shrink([0, 6, 0, 10], undefined)].map((v) => v.value);

      // Assert
      expect(shrinks).toContainEqual([0, 3, 0, 5]);
    });

    it('should try all items at once first for arrays having their minimal length', () => {
      // Arrange
      const { instance } = fakeHalvingArbitrary();
      const arb = new ArrayArbitrary(instance, 3, 3, 3, undefined, 0, undefined, []);

      // Act
      const shrinks = [...arb.shrink([3, 5, 7], undefined)].map((v) => v.value);

      // Assert
      expect(shrinks.slice(0, 2)).toEqual([
        [1, 2, 3],
        [1, 5, 7],
      ]);
    });

    it('should only pull the first shrunk value of each item when reaching the attempt to shrink all items at once', () => {
      // Arrange
      let numPulledFromItems = 0;
      const { instance, shrink } = fakeArbitrary<number>();
      shrink.mockImplementation(function* (value: number) {
        for (let next = value - 1; next >= 0; --next) {
          ++numPulledFromItems;
          yield new Value(next, undefined);
        }
      });
      const arb = new ArrayArbitrary(instance, 0, 10, 100, undefined, 0, undefined, []);
      const shrinks = arb.shrink([3, 5, 7], undefined);

      // Act
      const shorterArrays = [shrinks.next().value, shrinks.next().value];
      const numShrinkCallsForShorterArrays = shrink.mock.calls.length;
      const allItemsShrunk = shrinks.next().value;

      // Assert
      expect(shorterArrays.map((v) => (v as Value<number[]>).value)).toEqual([[], [5, 7]]);
      expect(numShrinkCallsForShorterArrays).toBe(0);
      expect((allItemsShrunk as Value<number[]>).value).toEqual([2, 4, 6]);
      expect(shrink).toHaveBeenCalledTimes(3);
      expect(numPulledFromItems).toBe(3);
    });

    it('should attach the contexts of the first shrunk values to the items when trying all items at once', () => {
      // Arrange
      const { instance, shrink } = fakeHalvingArbitrary();
      const arb = new ArrayArbitrary(instance, 0, 10, 100, undefined, 0, undefined, []);
      const allItemsShrunk = [...arb.shrink([3, 5, 7], undefined)][2];
      shrink.mockClear();

      // Act
      const shrinks = [...arb.shrink(allItemsShrunk.value, allItemsShrunk.context)];

      // Assert
      expect(allItemsShrunk.value).toEqual([1, 2, 3]);
      expect(shrinks).not.toHaveLength(0);
      expect(shrink).toHaveBeenCalledWith(1, '3>half');
      expect(shrink).toHaveBeenCalledWith(2, '5>half');
      expect(shrink).toHaveBeenCalledWith(3, '7>half');
    });

    it('should remove duplicated items when trying all items at once on arrays with set constraints', () => {
      // Arrange
      const { instance } = fakeHalvingArbitrary();
      const setBuilder = () => new SameValueSet((v: Value<number>) => v.value_);
      const arb = new ArrayArbitrary(instance, 0, 10, 100, undefined, 0, setBuilder, []);

      // Act
      const shrinks = [...arb.shrink([2, 3, 7], undefined)].map((v) => v.value);

      // Assert
      expect(shrinks.slice(0, 3)).toEqual([
        [],
        [3, 7],
        [1, 3], // [1, 1, 3] without its duplicated 1
      ]);
    });
  });
});

describe('ArrayArbitrary (integration)', () => {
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

function extractLengths(minLengthSeed: number, aLength: number, bLength: number, acceptedValues: Set<unknown>) {
  const minLength = minLengthSeed % (acceptedValues.size || 1);
  const [maxGeneratedLength, maxLength] = aLength < bLength ? [aLength, bLength] : [bLength, aLength];
  fc.pre(maxGeneratedLength >= acceptedValues.size);
  return { minLength, maxGeneratedLength, maxLength };
}

function fakeHalvingArbitrary() {
  // Any n > 0 shrinks to floor(n/2) then n-1, contexts tell where shrunk values come from
  const { instance, shrink } = fakeArbitrary<number>();
  shrink.mockImplementation((value: number) =>
    Iterator.from(
      value > 0 ? [new Value(Math.floor(value / 2), `${value}>half`), new Value(value - 1, `${value}>dec`)] : [],
    ),
  );
  return { instance, shrink };
}

function numChangedItems(value: number[], shrunk: number[]): number {
  if (shrunk.length !== value.length) {
    return 0;
  }
  return shrunk.filter((item, index) => item !== value[index]).length;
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
