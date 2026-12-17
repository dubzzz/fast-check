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
      expect(shrinks).toHaveLength(2 /* A */ + 1 /* B */ + 3 /* C */);
      expect(shrinks.map((v) => v.value)).toEqual([
        [shrinkA1, vB, vC],
        [shrinkA2, vB, vC],
        [vA, shrinkB1, vC],
        [vA, vB, shrinkC1],
        [vA, vB, shrinkC2],
        [vA, vB, shrinkC3],
      ]);
      expect(shrinkA).toHaveBeenCalledWith(vA, contextA);
      expect(shrinkB).toHaveBeenCalledWith(vB, contextB);
      expect(shrinkC).toHaveBeenCalledWith(vC, contextC);
    });

    it('should resume from the item whose shrink produced the value, then wrap around to the items before it', () => {
      // Arrange
      const vA = Symbol('a');
      const vB = Symbol('b');
      const vC = Symbol('c');
      const contextA = Symbol();
      const contextB = Symbol();
      const contextC = Symbol();
      const { instance: instanceA, generate: generateA, shrink: shrinkA } = fakeArbitrary<symbol>();
      const { instance: instanceB, generate: generateB, shrink: shrinkB } = fakeArbitrary<symbol>();
      const { instance: instanceC, generate: generateC, shrink: shrinkC } = fakeArbitrary<symbol>();
      generateA.mockReturnValueOnce(new Value(vA, contextA));
      generateB.mockReturnValueOnce(new Value(vB, contextB));
      generateC.mockReturnValueOnce(new Value(vC, contextC));
      const shrinkA1 = Symbol('a1');
      const shrinkB1 = Symbol('b1');
      const contextB1 = Symbol();
      const shrinkB2 = Symbol('b2');
      const shrinkC1 = Symbol('c1');
      shrinkA.mockImplementation(() => Iterator.from([new Value<symbol>(shrinkA1, undefined)]));
      shrinkB.mockImplementation((v) =>
        Iterator.from([v === vB ? new Value<symbol>(shrinkB1, contextB1) : new Value<symbol>(shrinkB2, undefined)]),
      );
      shrinkC.mockImplementation(() => Iterator.from([new Value<symbol>(shrinkC1, undefined)]));
      const { instance: mrng } = fakeRandom();
      const arb = new TupleArbitrary([instanceA, instanceB, instanceC]);
      const g = arb.generate(mrng, undefined);
      const shrunkOnB = [...arb.shrink(g.value, g.context)][1];

      // Act
      const shrinks = [...arb.shrink(shrunkOnB.value, shrunkOnB.context)];

      // Assert
      expect(shrunkOnB.value).toEqual([vA, shrinkB1, vC]);
      expect(shrinks.map((v) => v.value)).toEqual([
        [vA, shrinkB2, vC], // first the item whose shrink produced the value
        [vA, shrinkB1, shrinkC1], // then the items after it
        [shrinkA1, shrinkB1, vC], // and finally the items before it
      ]);
      expect(shrinkA).toHaveBeenLastCalledWith(vA, contextA);
      expect(shrinkB).toHaveBeenLastCalledWith(shrinkB1, contextB1);
      expect(shrinkC).toHaveBeenLastCalledWith(vC, contextC);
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
        expect(shrinks).toHaveLength(numShrinksA + numShrinksB + numShrinksC);
        // Let consider #0 to be the initial value and #n with n>0 to be the subsequent values (shrinks), we would have:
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

  it('should shrink items one after the other, starting from the one whose shrink produced the value', () =>
    fc.assert(
      fc.property(
        fc.array(fc.nat({ max: 20 }), { minLength: 1, maxLength: 5 }),
        fc.iterator(fc.nat(), { minLength: Number.POSITIVE_INFINITY }),
        (initialValues, shrinkPath) => {
          // Arrange
          const arbs = initialValues.map(() => new FakeIntegerArbitrary());
          const arb = new TupleArbitrary(arbs);
          let current = new Value(initialValues, undefined); // no context, the first item comes first
          let items = initialValues.map((v): Value<number> => new Value(v, undefined));
          let resumeAt = 0;

          // Act / Assert
          let shrinks: Value<number[]>[];
          do {
            shrinks = [...arb.shrink(current.value, current.context)];
            const expected: { idx: number; item: Value<number> }[] = [];
            for (let offset = 0; offset !== arbs.length; ++offset) {
              const idx = (resumeAt + offset) % arbs.length;
              for (const item of arbs[idx].shrink(items[idx].value, items[idx].context)) {
                expected.push({ idx, item });
              }
            }
            expect(shrinks.map((s) => s.value)).toEqual(
              expected.map(({ idx, item }) => items.map((v, i) => (i === idx ? item.value : v.value))),
            );
            if (shrinks.length !== 0) {
              const pos = shrinkPath.next().value! % shrinks.length;
              current = shrinks[pos];
              items = items.map((v, i) => (i === expected[pos].idx ? expected[pos].item : v));
              resumeAt = expected[pos].idx;
            }
          } while (shrinks.length !== 0);
        },
      ),
    ));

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
      ├> [2,97]
      |  ├> [0,97]
      |  |  ├> [0,99]
      |  |  └> [0,98]
      |  |     └> [0,100]
      |  ├> [2,99]
      |  |  └> [0,99]
      |  └> [2,98]
      |     ├> [2,100]
      |     |  └> [0,100]
      |     └> [0,98]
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
      |     ├> [3,100]
      |     |  ├> [0,100]
      |     |  └> [1,100]
      |     ├> [0,98]
      |     |  └> [0,100]
      |     └> [1,98]
      |        └> [1,100]
      ├> [4,99]
      |  ├> [2,99]
      |  |  └> [0,99]
      |  └> [3,99]
      |     ├> [0,99]
      |     └> [1,99]
      └> [4,98]
         ├> [4,100]
         |  ├> [2,100]
         |  |  └> [0,100]
         |  └> [3,100]
         |     ├> [0,100]
         |     └> [1,100]
         ├> [2,98]
         |  ├> [0,98]
         |  |  └> [0,100]
         |  └> [2,100]
         |     └> [0,100]
         └> [3,98]
            ├> [0,98]
            |  └> [0,100]
            ├> [1,98]
            |  └> [1,100]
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
