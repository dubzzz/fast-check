import { describe, it, expect, vi } from 'vitest';
import * as fc from 'fast-check';
import { nil } from '../../utils/iterator.js';
import { TupleArbitrary } from './TupleArbitrary.js';
import { Value } from '../../check/arbitrary/definition/Value.js';
import { FakeIntegerArbitrary, fakeArbitrary } from '../__test-helpers__/ArbitraryHelpers.js';
import { fakeRandom } from '../__test-helpers__/RandomHelpers.js';
import { cloneMethod, hasCloneMethod } from '../../check/symbols.js';
import {
  assertProduceValuesShrinkableWithoutContext,
  assertProduceCorrectValues,
  assertShrinkProducesSameValueWithoutInitialContext,
  assertShrinkProducesStrictlySmallerValue,
  assertProduceSameValueGivenSameSeed,
} from '../__test-helpers__/ArbitraryAssertions.js';
import { buildShrinkTree, renderTree, walkTree } from '../__test-helpers__/ShrinkTree.js';
import { Arbitrary } from '../../check/arbitrary/definition/Arbitrary.js';
import type { Random } from '../../random/generator/Random.js';

describe('TupleArbitrary', () => {
  describe('generate', () => {
    it('should merge results coming from underlyings and call them with the exact same inputs as the received ones', () => {
      // Arrange
      const expectedBiasFactor = 48;
      const vA = Symbol();
      const vB = Symbol();
      const vC = Symbol();
      const { instance: instanceA, generate: generateA } = fakeArbitrary<symbol>();
      const { instance: instanceB, generate: generateB } = fakeArbitrary<symbol>();
      const { instance: instanceC, generate: generateC } = fakeArbitrary<symbol>();
      generateA.mockReturnValueOnce(new Value(vA, undefined));
      generateB.mockReturnValueOnce(new Value(vB, undefined));
      generateC.mockReturnValueOnce(new Value(vC, undefined));
      const { instance: mrng } = fakeRandom();

      // Act
      const arb = new TupleArbitrary([instanceA, instanceB, instanceC]);
      const g = arb.generate(mrng, expectedBiasFactor);

      // Assert
      expect(g.value).toEqual([vA, vB, vC]);
      expect(generateA).toHaveBeenCalledWith(mrng, expectedBiasFactor);
      expect(generateB).toHaveBeenCalledWith(mrng, expectedBiasFactor);
      expect(generateC).toHaveBeenCalledWith(mrng, expectedBiasFactor);
    });

    it('should produce a cloneable instance if provided one cloneable underlying', () => {
      // Arrange
      const { instance: fakeArbitraryNotCloneableA, generate: generateA } = fakeArbitrary<string[]>();
      const { instance: fakeArbitraryCloneableB, generate: generateB } = fakeArbitrary<string[]>();
      generateA.mockReturnValue(new Value([], undefined));
      generateB.mockReturnValue(new Value(Object.defineProperty([], cloneMethod, { value: vi.fn() }), undefined));
      const { instance: mrng } = fakeRandom();

      // Act
      const arb = new TupleArbitrary([fakeArbitraryNotCloneableA, fakeArbitraryCloneableB]);
      const g = arb.generate(mrng, undefined);

      // Assert
      expect(g.hasToBeCloned).toBe(true);
      expect(hasCloneMethod(g.value)).toBe(true);
    });

    it('should not produce a cloneable instance if no cloneable underlyings', () => {
      // Arrange
      const { instance: fakeArbitraryNotCloneableA, generate: generateA } = fakeArbitrary<string[]>();
      const { instance: fakeArbitraryNotCloneableB, generate: generateB } = fakeArbitrary<string[]>();
      generateA.mockReturnValue(new Value([], undefined));
      generateB.mockReturnValue(new Value([], undefined));
      const { instance: mrng } = fakeRandom();

      // Act
      const arb = new TupleArbitrary([fakeArbitraryNotCloneableA, fakeArbitraryNotCloneableB]);
      const g = arb.generate(mrng, undefined);

      // Assert
      expect(g.hasToBeCloned).toBe(false);
      expect(hasCloneMethod(g.value)).toBe(false);
    });

    it('should not clone cloneable on generate', () => {
      // Arrange
      const { instance: fakeArbitraryNotCloneableA, generate: generateA } = fakeArbitrary<string[]>();
      const { instance: fakeArbitraryCloneableB, generate: generateB } = fakeArbitrary<string[]>();
      const cloneMethodImpl = vi.fn();
      generateA.mockReturnValue(new Value([], undefined));
      generateB.mockReturnValue(
        new Value(Object.defineProperty([], cloneMethod, { value: cloneMethodImpl }), undefined),
      );
      const { instance: mrng } = fakeRandom();

      // Act
      const arb = new TupleArbitrary([fakeArbitraryNotCloneableA, fakeArbitraryCloneableB]);
      arb.generate(mrng, undefined);

      // Assert
      expect(cloneMethodImpl).not.toHaveBeenCalled();
    });
  });

  describe('canShrinkWithoutContext', () => {
    it.each`
      canA     | canB     | canC
      ${false} | ${false} | ${false}
      ${false} | ${true}  | ${true}
      ${true}  | ${false} | ${true}
      ${true}  | ${true}  | ${false}
      ${true}  | ${true}  | ${true}
    `(
      'should merge results coming from underlyings for canShrinkWithoutContext if received array has the right size',
      ({ canA, canB, canC }) => {
        // Arrange
        const vA = Symbol();
        const vB = Symbol();
        const vC = Symbol();
        const { instance: instanceA, canShrinkWithoutContext: canShrinkWithoutContextA } = fakeArbitrary<symbol>();
        const { instance: instanceB, canShrinkWithoutContext: canShrinkWithoutContextB } = fakeArbitrary<symbol>();
        const { instance: instanceC, canShrinkWithoutContext: canShrinkWithoutContextC } = fakeArbitrary<symbol>();
        canShrinkWithoutContextA.mockReturnValueOnce(canA);
        canShrinkWithoutContextB.mockReturnValueOnce(canB);
        canShrinkWithoutContextC.mockReturnValueOnce(canC);

        // Act
        const arb = new TupleArbitrary([instanceA, instanceB, instanceC]);
        const out = arb.canShrinkWithoutContext([vA, vB, vC]);

        // Assert
        expect(out).toBe(canA && canB && canC);
        expect(canShrinkWithoutContextA).toHaveBeenCalledWith(vA);
        if (canA) expect(canShrinkWithoutContextB).toHaveBeenCalledWith(vB);
        else expect(canShrinkWithoutContextB).not.toHaveBeenCalled();
        if (canA && canB) expect(canShrinkWithoutContextC).toHaveBeenCalledWith(vC);
        else expect(canShrinkWithoutContextC).not.toHaveBeenCalled();
      },
    );

    it('should not call underlyings on canShrinkWithoutContext if size is invalid', () => {
      // Arrange
      const { instance: instanceA, canShrinkWithoutContext: canShrinkWithoutContextA } = fakeArbitrary<symbol>();
      const { instance: instanceB, canShrinkWithoutContext: canShrinkWithoutContextB } = fakeArbitrary<symbol>();
      const { instance: instanceC, canShrinkWithoutContext: canShrinkWithoutContextC } = fakeArbitrary<symbol>();

      // Act
      const arb = new TupleArbitrary([instanceA, instanceB, instanceC]);
      const out = arb.canShrinkWithoutContext([Symbol(), Symbol(), Symbol(), Symbol()]);

      // Assert
      expect(out).toBe(false);
      expect(canShrinkWithoutContextA).not.toHaveBeenCalled();
      expect(canShrinkWithoutContextB).not.toHaveBeenCalled();
      expect(canShrinkWithoutContextC).not.toHaveBeenCalled();
    });
  });

  describe('shrink', () => {
    it('should call back arbitraries on shrink with the initially returned contextq', () => {
      // Arrange
      const expectedBiasFactor = 48;
      const vA = Symbol();
      const vB = Symbol();
      const vC = Symbol();
      const contextA = Symbol();
      const contextB = Symbol();
      const contextC = Symbol();
      const { instance: instanceA, generate: generateA, shrink: shrinkA } = fakeArbitrary<symbol>();
      const { instance: instanceB, generate: generateB, shrink: shrinkB } = fakeArbitrary<symbol>();
      const { instance: instanceC, generate: generateC, shrink: shrinkC } = fakeArbitrary<symbol>();
      generateA.mockReturnValueOnce(new Value(vA, contextA));
      generateB.mockReturnValueOnce(new Value(vB, contextB));
      generateC.mockReturnValueOnce(new Value(vC, contextC));
      const shrinkA1 = Symbol();
      const shrinkA2 = Symbol();
      const shrinkB1 = Symbol();
      const shrinkC1 = Symbol();
      const shrinkC2 = Symbol();
      const shrinkC3 = Symbol();
      shrinkA.mockReturnValueOnce(
        Iterator.from([new Value(shrinkA1 as symbol, undefined), new Value(shrinkA2, undefined)]),
      );
      shrinkB.mockReturnValueOnce(Iterator.from([new Value(shrinkB1 as symbol, undefined)]));
      shrinkC.mockReturnValueOnce(
        Iterator.from([
          new Value(shrinkC1 as symbol, undefined),
          new Value(shrinkC2, undefined),
          new Value(shrinkC3, undefined),
        ]),
      );
      const { instance: mrng } = fakeRandom();

      // Act
      const arb = new TupleArbitrary([instanceA, instanceB, instanceC]);
      const g = arb.generate(mrng, expectedBiasFactor);
      const shrinks = [...arb.shrink(g.value, g.context)];

      // Assert
      expect(shrinks).toHaveLength(1 /* all */ + 2 /* A */ + 1 /* B */ + 3 /* C */);
      expect(shrinks.map((v) => v.value)).toEqual([
        [shrinkA1, shrinkB1, shrinkC1],
        [shrinkA1, vB, vC],
        [shrinkA2, vB, vC],
        [vA, shrinkB1, vC],
        [vA, vB, shrinkC1],
        [vA, vB, shrinkC2],
        [vA, vB, shrinkC3],
      ]);
      expect(shrinkA).toHaveBeenCalledTimes(1);
      expect(shrinkA).toHaveBeenCalledWith(vA, contextA);
      expect(shrinkB).toHaveBeenCalledTimes(1);
      expect(shrinkB).toHaveBeenCalledWith(vB, contextB);
      expect(shrinkC).toHaveBeenCalledTimes(1);
      expect(shrinkC).toHaveBeenCalledWith(vC, contextC);
    });

    it.each([
      { numShrinksA: 2, numShrinksB: 3, numShrinksC: 4 },
      { numShrinksA: 7, numShrinksB: 11, numShrinksC: 5 },
    ])(
      'should clone cloneable on shrink (a:$numShrinksA,b:$numShrinksB,c:$numShrinksC)',
      ({ numShrinksA, numShrinksB, numShrinksC }) => {
        // Arrange
        const {
          instance: fakeArbitraryNotCloneableA,
          generate: generateA,
          shrink: shrinkA,
        } = fakeArbitrary<string[]>();
        const { instance: fakeArbitraryCloneableB, generate: generateB, shrink: shrinkB } = fakeArbitrary<string[]>();
        const {
          instance: fakeArbitraryNotCloneableC,
          generate: generateC,
          shrink: shrinkC,
        } = fakeArbitrary<string[]>();
        const cloneMethodImpl = vi
          .fn()
          .mockImplementation(() => Object.defineProperty([], cloneMethod, { value: cloneMethodImpl }));
        generateA.mockReturnValue(new Value([], undefined));
        shrinkA.mockReturnValue(
          Iterator.from([...Array.from({ length: numShrinksA }).map(() => new Value([], undefined))]),
        );
        generateB.mockReturnValue(
          new Value(Object.defineProperty([], cloneMethod, { value: cloneMethodImpl }), undefined),
        );
        shrinkB.mockReturnValue(
          Iterator.from([...Array.from({ length: numShrinksB }).map(() => new Value([], undefined))]),
        );
        generateC.mockReturnValue(new Value([], undefined));
        shrinkC.mockReturnValue(
          Iterator.from([...Array.from({ length: numShrinksC }).map(() => new Value([], undefined))]),
        );
        const { instance: mrng } = fakeRandom();

        // Act
        const arb = new TupleArbitrary([
          fakeArbitraryNotCloneableA,
          fakeArbitraryCloneableB,
          fakeArbitraryNotCloneableC,
        ]);
        const g = arb.generate(mrng, undefined);
        expect(cloneMethodImpl).not.toHaveBeenCalled();
        const shrinkLazy = arb.shrink(g.value, g.context);
        expect(cloneMethodImpl).not.toHaveBeenCalled();
        const shrinks = [...shrinkLazy];

        // Assert
        expect(shrinks).toHaveLength(1 + numShrinksA + numShrinksB + numShrinksC);
        // Let consider #0 to be the initial value and #n with n>0 to be the subsequent values (shrinks), we would have:
        // - [a#1, b#1, c#1]  -> no clone needed, b#1 is already a fresh instance
        // - [a#1, b#0, c#0]  -> we have to clone b#0
        // - ...              -> we have to clone b#0
        // - [a#n, b#0, c#0]  -> we have to clone b#0
        // - [a#0, b#1, c#0]  -> no clone needed, b#1 is already a fresh instance
        // - ...              -> no clone needed, b#? is already a fresh instance
        // - [a#0, b#n, c#0]  -> no clone needed, b#n is already a fresh instance
        // - [a#0, b#0, c#1]  -> we have to clone b#0
        // - ...              -> we have to clone b#0
        // - [a#0, b#0, c#n]  -> we have to clone b#0
        expect(cloneMethodImpl).toHaveBeenCalledTimes(numShrinksA + numShrinksC);
      },
    );
  });

  describe('shrink (group phase)', () => {
    const tupleOfCountdowns = (n: number) =>
      new TupleArbitrary(Array.from({ length: n }, () => new CountdownArbitrary()));
    const valuesOf = (shrinks: IteratorObject<Value<number[]>>) => [...shrinks].map((v) => v.value);

    it.each`
      origin
      ${'generated value'}
      ${'value without context'}
    `('should start by shrinking all the items at once on a $origin', ({ origin }) => {
      // Arrange
      const items = [new CountdownArbitrary(5), new CountdownArbitrary(0), new CountdownArbitrary(3)];
      const arb = new TupleArbitrary<number[]>(items);
      const { instance: mrng } = fakeRandom();
      const g = origin === 'generated value' ? arb.generate(mrng, undefined) : new Value([5, 0, 3], undefined);

      // Act
      const shrinks = valuesOf(arb.shrink(g.value, g.context));

      // Assert
      expect(g.value).toEqual([5, 0, 3]);
      expect(shrinks).toEqual([
        [0, 0, 0], // all the items that can be shrunk, replaced by their first shrink
        [0, 0, 3], // then item by item
        [4, 0, 3],
        [5, 0, 0],
        [5, 0, 2],
      ]);
    });

    it('should try both halves of a range when its candidate did not fail', () => {
      // Arrange
      const arb = tupleOfCountdowns(8);

      // Act
      const shrinks = valuesOf(arb.shrink([5, 5, 5, 5, 5, 5, 5, 5], undefined));

      // Assert
      expect(shrinks.slice(0, 8)).toEqual([
        [0, 0, 0, 0, 0, 0, 0, 0], // [0,8)
        [0, 0, 0, 0, 5, 5, 5, 5], // [0,4)
        [0, 0, 5, 5, 5, 5, 5, 5], // [0,2)
        [5, 5, 0, 0, 5, 5, 5, 5], // [2,4)
        [5, 5, 5, 5, 0, 0, 0, 0], // [4,8)
        [5, 5, 5, 5, 0, 0, 5, 5], // [4,6)
        [5, 5, 5, 5, 5, 5, 0, 0], // [6,8)
        [0, 5, 5, 5, 5, 5, 5, 5], // then item by item
      ]);
    });

    it('should go on with the ranges still pending after the success of a range', () => {
      // Arrange
      const arb = tupleOfCountdowns(8);
      const firstHalf = [...arb.shrink([5, 5, 5, 5, 5, 5, 5, 5], undefined)][1];

      // Act
      const shrinks = valuesOf(arb.shrink(firstHalf.value, firstHalf.context));

      // Assert
      expect(firstHalf.value).toEqual([0, 0, 0, 0, 5, 5, 5, 5]);
      expect(shrinks.slice(0, 4)).toEqual([
        [0, 0, 0, 0, 0, 0, 0, 0], // [4,8)
        [0, 0, 0, 0, 0, 0, 5, 5], // [4,6)
        [0, 0, 0, 0, 5, 5, 0, 0], // [6,8)
        [0, 0, 0, 0, 0, 5, 5, 5], // then item by item
      ]);
    });

    it('should not shrink items by groups anymore after the success of a single item', () => {
      // Arrange
      const arb = tupleOfCountdowns(8);
      const firstItem = [...arb.shrink([5, 5, 5, 5, 5, 5, 5, 5], undefined)][7];

      // Act
      const shrinks = valuesOf(arb.shrink(firstItem.value, firstItem.context));

      // Assert
      expect(firstItem.value).toEqual([0, 5, 5, 5, 5, 5, 5, 5]);
      expect(shrinks).toHaveLength(7 * 2);
      for (const shrink of shrinks) {
        expect(shrink.filter((v, idx) => v !== firstItem.value[idx])).toHaveLength(1);
      }
    });

    it('should skip the ranges changing less than two items or the same items as the range they come from', () => {
      // Arrange
      const arb = tupleOfCountdowns(8);

      // Act
      const shrinks = valuesOf(arb.shrink([5, 5, 0, 0, 0, 0, 0, 5], undefined));

      // Assert
      expect(shrinks).toEqual([
        [0, 0, 0, 0, 0, 0, 0, 0], // [0,8)
        [0, 0, 0, 0, 0, 0, 0, 5], // [0,4), then [0,2) changes the same items, [2,4) and [4,8) less than two items
        [0, 5, 0, 0, 0, 0, 0, 5], // then item by item
        [4, 5, 0, 0, 0, 0, 0, 5],
        [5, 0, 0, 0, 0, 0, 0, 5],
        [5, 4, 0, 0, 0, 0, 0, 5],
        [5, 5, 0, 0, 0, 0, 0, 0],
        [5, 5, 0, 0, 0, 0, 0, 4],
      ]);
    });

    it('should only shrink item by item when less than two items can be shrunk', () => {
      // Arrange
      const arb = tupleOfCountdowns(3);

      // Act
      const shrinks = valuesOf(arb.shrink([0, 3, 0], undefined));

      // Assert
      expect(shrinks).toEqual([
        [0, 0, 0],
        [0, 2, 0],
      ]);
    });

    it('should call the shrinker of each item at most once per shrink and only when needed', () => {
      // Arrange
      const items = Array.from({ length: 4 }, () => new CountdownArbitrary());
      const arb = new TupleArbitrary(items);

      // Act / Assert
      const shrinks = arb.shrink([5, 5, 5, 5], undefined);
      expect(items.map((item) => item.numShrinkCalls)).toEqual([0, 0, 0, 0]);
      const firstShrink = shrinks.next();
      expect(firstShrink.done ? undefined : firstShrink.value.value).toEqual([0, 0, 0, 0]);
      expect(items.map((item) => item.numShrinkCalls)).toEqual([1, 1, 1, 1]);
      expect([...shrinks]).toHaveLength(2 /* [0,2) and [2,4) */ + 4 * 2 /* item by item */);
      expect(items.map((item) => item.numShrinkCalls)).toEqual([1, 1, 1, 1]);
    });

    it('should not try more than n-1 group candidates along the whole shrink of n items', async () => {
      await fc.assert(
        fc.property(fc.integer({ min: 2, max: 40 }), fc.uniqueArray(fc.nat(39)), (n, relevantItems) => {
          // Arrange
          const arb = tupleOfCountdowns(n);
          const isRelevant = (idx: number) => relevantItems.includes(idx);
          const isCounterexample = (t: number[]) => t.every((v, idx) => !isRelevant(idx) || v !== 0);
          const initialValue = Array.from({ length: n }, () => 3);
          let current = new Value(initialValue, undefined);
          let numGroupCandidates = 0;

          // Act
          let shrinks = arb.shrink(current.value, current.context);
          for (let next = shrinks.next(); !next.done; next = shrinks.next()) {
            const candidate = next.value;
            if (candidate.value.filter((v, idx) => v !== current.value[idx]).length >= 2) {
              ++numGroupCandidates;
            }
            if (isCounterexample(candidate.value)) {
              current = candidate;
              shrinks = arb.shrink(current.value, current.context);
            }
          }

          // Assert
          expect(numGroupCandidates).toBeLessThanOrEqual(n - 1);
          expect(current.value).toEqual(Array.from({ length: n }, (_, idx) => (isRelevant(idx) ? 1 : 0)));
        }),
      );
    });
  });
});

describe('TupleArbitrary (integration)', () => {
  const isCorrect = (value: number[]) => Array.isArray(value) && value.length === 3;

  const isStrictlySmaller = (t1: number[], t2: number[]) => t1.findIndex((v, idx) => v < t2[idx]) !== -1;

  const tupleBuilder = () =>
    new TupleArbitrary([new FakeIntegerArbitrary(), new FakeIntegerArbitrary(), new FakeIntegerArbitrary()]);

  it('should produce the same values given the same seed', async () => {
    await assertProduceSameValueGivenSameSeed(tupleBuilder);
  });

  it('should only produce correct values', async () => {
    await assertProduceCorrectValues(tupleBuilder, isCorrect);
  });

  it('should produce values seen as shrinkable without any context', async () => {
    await assertProduceValuesShrinkableWithoutContext(tupleBuilder);
  });

  it('should be able to shrink to the same values without initial context (if underlyings do)', async () => {
    await assertShrinkProducesSameValueWithoutInitialContext(tupleBuilder);
  });

  it('should preserve strictly smaller ordering in shrink (if underlyings do)', async () => {
    await assertShrinkProducesStrictlySmallerValue(tupleBuilder, isStrictlySmaller);
  });

  it('should produce the right shrinking tree', () => {
    // Arrange
    const arb = new TupleArbitrary([new FirstArbitrary(), new SecondArbitrary()]);
    const { instance: mrng } = fakeRandom();

    // Act
    const g = arb.generate(mrng, undefined);
    const renderedTree = renderTree(buildShrinkTree(arb, g)).join('\n');

    // Assert
    expect(g.hasToBeCloned).toBe(false);
    expect(g.value).toBe(g.value_);
    expect(g.value).toEqual([expectedFirst, expectedSecond]);
    expect(renderedTree).toMatchInlineSnapshot(`
      "[4,97]
      ├> [2,99]
      |  └> [0,99]
      ├> [2,97]
      |  ├> [0,97]
      |  |  ├> [0,99]
      |  |  └> [0,98]
      |  |     └> [0,100]
      |  ├> [2,99]
      |  |  └> [0,99]
      |  └> [2,98]
      |     ├> [0,98]
      |     |  └> [0,100]
      |     └> [2,100]
      |        └> [0,100]
      ├> [3,97]
      |  ├> [0,97]
      |  |  ├> [0,99]
      |  |  └> [0,98]
      |  |     └> [0,100]
      |  ├> [1,97]
      |  |  ├> [1,99]
      |  |  └> [1,98]
      |  |     └> [1,100]
      |  ├> [3,99]
      |  |  ├> [0,99]
      |  |  └> [1,99]
      |  └> [3,98]
      |     ├> [0,98]
      |     |  └> [0,100]
      |     ├> [1,98]
      |     |  └> [1,100]
      |     └> [3,100]
      |        ├> [0,100]
      |        └> [1,100]
      ├> [4,99]
      |  ├> [2,99]
      |  |  └> [0,99]
      |  └> [3,99]
      |     ├> [0,99]
      |     └> [1,99]
      └> [4,98]
         ├> [2,98]
         |  ├> [0,98]
         |  |  └> [0,100]
         |  └> [2,100]
         |     └> [0,100]
         ├> [3,98]
         |  ├> [0,98]
         |  |  └> [0,100]
         |  ├> [1,98]
         |  |  └> [1,100]
         |  └> [3,100]
         |     ├> [0,100]
         |     └> [1,100]
         └> [4,100]
            ├> [2,100]
            |  └> [0,100]
            └> [3,100]
               ├> [0,100]
               └> [1,100]"
    `);
  });

  it('should not re-use twice the same instance of cloneable', () => {
    // Arrange
    const alreadySeenCloneable = new Set<unknown>();
    const arb = new TupleArbitrary([new FirstArbitrary(), new CloneableArbitrary(), new SecondArbitrary()]);
    const { instance: mrng } = fakeRandom();

    // Act
    const g = arb.generate(mrng, undefined);
    const treeA = buildShrinkTree(arb, g);
    const treeB = buildShrinkTree(arb, g);

    // Assert
    walkTree(treeA, ([_first, cloneable, _second]) => {
      expect(alreadySeenCloneable.has(cloneable)).toBe(false);
      alreadySeenCloneable.add(cloneable);
    });
    walkTree(treeB, ([_first, cloneable, _second]) => {
      expect(alreadySeenCloneable.has(cloneable)).toBe(false);
      alreadySeenCloneable.add(cloneable);
    });
  });
});

// Helpers

const expectedFirst = 4;
const expectedSecond = 97;

class FirstArbitrary extends Arbitrary<number> {
  generate(_mrng: Random): Value<number> {
    return new Value(expectedFirst, { step: 2 });
  }
  canShrinkWithoutContext(_value: unknown): _value is number {
    throw new Error('No call expected in that scenario');
  }
  shrink(value: number, context?: unknown): IteratorObject<Value<number>> {
    if (typeof context !== 'object' || context === null || !('step' in context)) {
      throw new Error('Invalid context for FirstArbitrary');
    }
    if (value <= 0) {
      return nil;
    }
    const currentStep = (context as { step: number }).step;
    const nextStep = currentStep + 1;
    return Iterator.from([
      ...(value - currentStep >= 0 ? [new Value(value - currentStep, { step: nextStep })] : []),
      ...(value - currentStep + 1 >= 0 ? [new Value(value - currentStep + 1, { step: nextStep })] : []),
    ]);
  }
}
class SecondArbitrary extends Arbitrary<number> {
  generate(_mrng: Random): Value<number> {
    return new Value(expectedSecond, { step: 2 });
  }
  canShrinkWithoutContext(_value: unknown): _value is number {
    throw new Error('No call expected in that scenario');
  }
  shrink(value: number, context?: unknown): IteratorObject<Value<number>> {
    if (typeof context !== 'object' || context === null || !('step' in context)) {
      throw new Error('Invalid context for SecondArbitrary');
    }
    if (value >= 100) {
      return nil;
    }
    const currentStep = (context as { step: number }).step;
    const nextStep = currentStep + 1;
    return Iterator.from([
      ...(value + currentStep <= 100 ? [new Value(value + currentStep, { step: nextStep })] : []),
      ...(value + currentStep - 1 <= 100 ? [new Value(value + currentStep - 1, { step: nextStep })] : []),
    ]);
  }
}

/** Shrinks any positive integer towards zero: zero first, then the value minus one */
class CountdownArbitrary extends Arbitrary<number> {
  numShrinkCalls = 0;
  constructor(readonly generatedValue: number = 5) {
    super();
  }
  generate(_mrng: Random): Value<number> {
    return new Value(this.generatedValue, undefined);
  }
  canShrinkWithoutContext(value: unknown): value is number {
    return typeof value === 'number' && Number.isInteger(value) && value >= 0;
  }
  shrink(value: number, _context?: unknown): IteratorObject<Value<number>> {
    ++this.numShrinkCalls;
    if (value === 0) {
      return nil;
    }
    return Iterator.from([new Value(0, undefined), ...(value - 1 !== 0 ? [new Value(value - 1, undefined)] : [])]);
  }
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
