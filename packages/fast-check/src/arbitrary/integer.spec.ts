import { describe, it, expect, vi } from 'vitest';
import * as fc from 'fast-check';
import type { IntegerConstraintsInternal } from './integer.js';
import { integer } from './integer.js';

import { fakeArbitrary } from './__test-helpers__/ArbitraryHelpers.js';

import * as IntegerArbitraryMock from './_internals/IntegerArbitrary.js';
import { declareCleaningHooksForSpies } from './__test-helpers__/SpyCleaner.js';

function fakeIntegerArbitrary() {
  const instance = fakeArbitrary<number>().instance as IntegerArbitraryMock.IntegerArbitrary;
  return instance;
}

describe('integer', () => {
  declareCleaningHooksForSpies();

  it('should instantiate IntegerArbitrary(-0x80000000, 0x7fffffff) for integer()', () => {
    // Arrange
    const instance = fakeIntegerArbitrary();
    const IntegerArbitrary = vi.spyOn(IntegerArbitraryMock, 'IntegerArbitrary');
    IntegerArbitrary.mockImplementation(function () {
      return instance;
    });

    // Act
    const arb = integer();

    // Assert
    expect(IntegerArbitrary).toHaveBeenCalledWith(-0x80000000, 0x7fffffff, false);
    expect(arb).toBe(instance);
  });

  it('should instantiate IntegerArbitrary(-0x80000000, 0x7fffffff) for integer({})', () => {
    // Arrange
    const instance = fakeIntegerArbitrary();
    const IntegerArbitrary = vi.spyOn(IntegerArbitraryMock, 'IntegerArbitrary');
    IntegerArbitrary.mockImplementation(function () {
      return instance;
    });

    // Act
    const arb = integer({});

    // Assert
    expect(IntegerArbitrary).toHaveBeenCalledWith(-0x80000000, 0x7fffffff, false);
    expect(arb).toBe(instance);
  });

  it('should instantiate IntegerArbitrary(min, 0x7fffffff) for integer({min})', async () =>
    await fc.assert(
      fc.property(fc.integer({ min: Number.MIN_SAFE_INTEGER, max: 0x7fffffff }), (min) => {
        // Arrange
        const instance = fakeIntegerArbitrary();
        const IntegerArbitrary = vi.spyOn(IntegerArbitraryMock, 'IntegerArbitrary');
        IntegerArbitrary.mockImplementation(function () {
          return instance;
        });

        // Act
        const arb = integer({ min });

        // Assert
        expect(IntegerArbitrary).toHaveBeenCalledWith(min, 0x7fffffff, false);
        expect(arb).toBe(instance);
      }),
    ));

  it('should instantiate IntegerArbitrary(-0x80000000, max) for integer({max})', async () =>
    await fc.assert(
      fc.property(fc.integer({ min: -0x80000000, max: Number.MAX_SAFE_INTEGER }), (max) => {
        // Arrange
        const instance = fakeIntegerArbitrary();
        const IntegerArbitrary = vi.spyOn(IntegerArbitraryMock, 'IntegerArbitrary');
        IntegerArbitrary.mockImplementation(function () {
          return instance;
        });

        // Act
        const arb = integer({ max });

        // Assert
        expect(IntegerArbitrary).toHaveBeenCalledWith(-0x80000000, max, false);
        expect(arb).toBe(instance);
      }),
    ));

  it('should instantiate IntegerArbitrary(min, max) for integer({min, max})', async () =>
    await fc.assert(
      fc.property(fc.maxSafeInteger(), fc.maxSafeInteger(), (a, b) => {
        // Arrange
        const [min, max] = a < b ? [a, b] : [b, a];
        const instance = fakeIntegerArbitrary();
        const IntegerArbitrary = vi.spyOn(IntegerArbitraryMock, 'IntegerArbitrary');
        IntegerArbitrary.mockImplementation(function () {
          return instance;
        });

        // Act
        const arb = integer({ min, max });

        // Assert
        expect(IntegerArbitrary).toHaveBeenCalledWith(min, max, false);
        expect(arb).toBe(instance);
      }),
    ));

  it('should instantiate IntegerArbitrary(min, max, true) when asked not to shrink on the magnitude first', async () =>
    await fc.assert(
      fc.property(fc.maxSafeInteger(), fc.maxSafeInteger(), (a, b) => {
        // Arrange
        const [min, max] = a < b ? [a, b] : [b, a];
        const instance = fakeIntegerArbitrary();
        const IntegerArbitrary = vi.spyOn(IntegerArbitraryMock, 'IntegerArbitrary');
        IntegerArbitrary.mockImplementation(function () {
          return instance;
        });
        const constraints: IntegerConstraintsInternal = { min, max, noMagnitudeFirstShrink: true };

        // Act
        const arb = integer(constraints);

        // Assert
        expect(IntegerArbitrary).toHaveBeenCalledWith(min, max, true);
        expect(arb).toBe(instance);
      }),
    ));

  it('should throw when minimum value is greater than default maximum one', async () =>
    await fc.assert(
      fc.property(fc.integer({ min: 0x80000000, max: Number.MAX_SAFE_INTEGER }), (min) => {
        // Arrange / Act / Assert
        expect(() => integer({ min })).toThrowError();
      }),
    ));

  it('should throw when maximum value is lower than default minimum one', async () =>
    await fc.assert(
      fc.property(fc.integer({ min: Number.MIN_SAFE_INTEGER, max: -0x80000001 }), (max) => {
        // Arrange / Act / Assert
        expect(() => integer({ max })).toThrowError();
      }),
    ));

  it('should throw when minimum value is greater than maximum one', async () =>
    await fc.assert(
      fc.property(fc.maxSafeInteger(), fc.maxSafeInteger(), (a, b) => {
        // Arrange
        fc.pre(a !== b);
        const [low, high] = a < b ? [a, b] : [b, a];

        // Act / Assert
        expect(() => integer({ min: high, max: low })).toThrowError();
      }),
    ));

  it('should throw when minimum value or maximum value is not an integer', async () => {
    await fc.assert(
      fc.property(
        fc.oneof(fc.tuple(fc.maxSafeInteger(), fc.double()), fc.tuple(fc.double(), fc.double())),
        ([a, b]) => {
          // Arrange
          fc.pre(!Number.isInteger(a) || !Number.isInteger(b));
          fc.pre(a !== b);
          const [low, high] = a < b ? [a, b] : [b, a];

          // Act / Assert
          expect(() => integer({ min: low, max: high })).toThrowError();
        },
      ),
    );
  });
});
