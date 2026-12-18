import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { areEqualValues, groupEqualValues, zipWhileEqualValues } from './EqualValues.js';
import { Value } from '../../../check/arbitrary/definition/Value.js';

describe('areEqualValues', () => {
  it('should consider primitive values as equal if and only if they are equal in the sense of Object.is', async () => {
    await fc.assert(
      fc.property(fc.anything({ maxDepth: 0 }), fc.anything({ maxDepth: 0 }), (a, b) => {
        // Arrange / Act / Assert
        expect(areEqualValues(a, b)).toBe(Object.is(a, b));
      }),
    );
  });

  it('should consider structurally equal objects as equal', () => {
    // Arrange / Act / Assert
    expect(areEqualValues({ a: [1, 2] }, { a: [1, 2] })).toBe(true);
    expect(areEqualValues([1, 2], [1, 2])).toBe(true);
    expect(areEqualValues({ a: [1, 2] }, { a: [2, 1] })).toBe(false);
    expect(areEqualValues([0], [-0])).toBe(false);
    expect(areEqualValues([1], 1)).toBe(false);
  });

  it('should not consider values that cannot be serialized as equal', () => {
    // Arrange
    const throwingGetter = () => ({
      get a(): number {
        throw new Error('not serializable');
      },
    });

    // Act / Assert
    expect(areEqualValues(throwingGetter(), throwingGetter())).toBe(false);
    expect(areEqualValues({ a: 1 }, throwingGetter())).toBe(false);
    expect(areEqualValues(throwingGetter(), { a: 1 })).toBe(false);
  });
});

describe('groupEqualValues', () => {
  it('should group together the indices of the equal values', () => {
    // Arrange
    const values = [1, 'a', [1], 2, 1, [1], 'a', -0, 0, Number.NaN, Number.NaN, 1];

    // Act
    const groups = groupEqualValues(values);

    // Assert
    expect(groups).toEqual([
      [0, 4, 11],
      [2, 5],
      [1, 6],
      [9, 10],
    ]);
  });

  it('should never group values that cannot be serialized', () => {
    // Arrange
    const throwingGetter = () => ({
      get a(): number {
        throw new Error('not serializable');
      },
    });
    const values = [throwingGetter(), 1, throwingGetter(), 1, { a: 1 }, { a: 1 }];

    // Act
    const groups = groupEqualValues(values);

    // Assert
    expect(groups).toEqual([
      [1, 3],
      [4, 5],
    ]);
  });

  it('should only build groups of at least two equal values, covering all the duplicated values', async () => {
    await fc.assert(
      fc.property(
        fc.array(fc.oneof(fc.nat(3), fc.constantFrom('a', 'b'), fc.array(fc.nat(1), { maxLength: 2 }))),
        (values) => {
          // Arrange / Act
          const groups = groupEqualValues(values);

          // Assert
          const grouped = new Set<number>();
          for (const group of groups) {
            expect(group.length).toBeGreaterThanOrEqual(2);
            for (let index = 0; index !== group.length; ++index) {
              expect(grouped.has(group[index])).toBe(false);
              grouped.add(group[index]);
              expect(areEqualValues(values[group[0]], values[group[index]])).toBe(true);
              if (index !== 0) {
                expect(group[index]).toBeGreaterThan(group[index - 1]);
              }
            }
          }
          for (let index = 0; index !== values.length; ++index) {
            const hasEqualOther = values.some(
              (v, otherIndex) => otherIndex !== index && areEqualValues(v, values[index]),
            );
            expect(grouped.has(index)).toBe(hasEqualOther);
          }
        },
      ),
    );
  });
});

describe('zipWhileEqualValues', () => {
  const toValues = (vs: unknown[]) => vs.map((v) => new Value(v, undefined));

  it('should zip the iterators as long as they produce equal values', () => {
    // Arrange
    const its = [
      toValues([1, 2, [3], 4, 5])[Symbol.iterator](),
      toValues([1, 2, [3], 0, 5])[Symbol.iterator](),
      toValues([1, 2, [3], 4])[Symbol.iterator](),
    ];

    // Act
    const zipped = [...zipWhileEqualValues(its)].map((step) => step.map((v) => v.value_));

    // Assert
    expect(zipped).toEqual([
      [1, 1, 1],
      [2, 2, 2],
      [[3], [3], [3]],
    ]);
  });

  it('should not produce anything when there is no iterator', () => {
    // Arrange / Act
    const zipped = [...zipWhileEqualValues([])];

    // Assert
    expect(zipped).toEqual([]);
  });

  it('should stop as soon as one of the iterators is exhausted', () => {
    // Arrange
    const its = [toValues([1, 2, 3])[Symbol.iterator](), toValues([1])[Symbol.iterator]()];

    // Act
    const zipped = [...zipWhileEqualValues(its)].map((step) => step.map((v) => v.value_));

    // Assert
    expect(zipped).toEqual([[1, 1]]);
  });
});
