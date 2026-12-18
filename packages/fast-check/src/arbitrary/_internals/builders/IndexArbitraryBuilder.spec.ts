import { describe, it, expect, vi } from 'vitest';
import * as fc from 'fast-check';
import { buildBigIntIndexArbitrary, buildIndexArbitrary } from './IndexArbitraryBuilder.js';
import { fakeArbitrary } from '../../__test-helpers__/ArbitraryHelpers.js';
import { declareCleaningHooksForSpies } from '../../__test-helpers__/SpyCleaner.js';

import * as BigIntArbitraryMock from '../BigIntArbitrary.js';
import * as IntegerArbitraryMock from '../IntegerArbitrary.js';

describe('buildIndexArbitrary', () => {
  declareCleaningHooksForSpies();

  it('should instantiate IntegerArbitrary restricted to its legacy bias', async () =>
    await fc.assert(
      fc.property(fc.maxSafeInteger(), fc.maxSafeInteger(), (a, b) => {
        // Arrange
        const [min, max] = a < b ? [a, b] : [b, a];
        const instance = fakeArbitrary<number>().instance as IntegerArbitraryMock.IntegerArbitrary;
        const IntegerArbitrary = vi.spyOn(IntegerArbitraryMock, 'IntegerArbitrary');
        IntegerArbitrary.mockImplementation(function () {
          return instance;
        });

        // Act
        const arb = buildIndexArbitrary(min, max);

        // Assert
        expect(IntegerArbitrary).toHaveBeenCalledWith(min, max, true);
        expect(arb).toBe(instance);
      }),
    ));

  it('should throw when the range is empty', async () =>
    await fc.assert(
      fc.property(fc.maxSafeInteger(), fc.maxSafeInteger(), (a, b) => {
        // Arrange
        fc.pre(a !== b);
        const [min, max] = a < b ? [b, a] : [a, b];

        // Act / Assert
        expect(() => buildIndexArbitrary(min, max)).toThrowError();
      }),
    ));

  it('should throw when one of the bounds is not an integer', async () =>
    await fc.assert(
      fc.property(fc.integer(), fc.integer(), fc.constantFrom(0.5, Number.NaN), (a, b, extra) => {
        // Arrange
        const [min, max] = a < b ? [a, b] : [b, a];

        // Act / Assert
        expect(() => buildIndexArbitrary(min + extra, max)).toThrowError();
        expect(() => buildIndexArbitrary(min, max + extra)).toThrowError();
      }),
    ));
});

describe('buildBigIntIndexArbitrary', () => {
  declareCleaningHooksForSpies();

  it('should instantiate BigIntArbitrary restricted to its legacy bias', async () =>
    await fc.assert(
      fc.property(fc.bigInt(), fc.bigInt(), (a, b) => {
        // Arrange
        const [min, max] = a < b ? [a, b] : [b, a];
        const instance = fakeArbitrary<bigint>().instance as BigIntArbitraryMock.BigIntArbitrary;
        const BigIntArbitrary = vi.spyOn(BigIntArbitraryMock, 'BigIntArbitrary');
        BigIntArbitrary.mockImplementation(function () {
          return instance;
        });

        // Act
        const arb = buildBigIntIndexArbitrary(min, max);

        // Assert
        expect(BigIntArbitrary).toHaveBeenCalledWith(min, max, true);
        expect(arb).toBe(instance);
      }),
    ));

  it('should throw when the range is empty', async () =>
    await fc.assert(
      fc.property(fc.bigInt(), fc.bigInt(), (a, b) => {
        // Arrange
        fc.pre(a !== b);
        const [min, max] = a < b ? [b, a] : [a, b];

        // Act / Assert
        expect(() => buildBigIntIndexArbitrary(min, max)).toThrowError();
      }),
    ));
});
