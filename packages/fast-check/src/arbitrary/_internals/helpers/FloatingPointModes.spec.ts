import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { xorshift128plus } from 'pure-rand/generator/xorshift128plus';
import type { Arbitrary } from '../../../check/arbitrary/definition/Arbitrary.js';
import { Random } from '../../../random/generator/Random.js';
import type { DoubleConstraints } from '../../double.js';
import { double } from '../../double.js';
import type { FloatConstraints } from '../../float.js';
import { float } from '../../float.js';
import { doubleToIndex } from './DoubleHelpers.js';
import { EPSILON_32, floatToIndex, MAX_VALUE_32, MIN_VALUE_32 } from './FloatHelpers.js';
import { doubleConstraints, floatConstraints, is32bits } from '../../__test-helpers__/FloatingPointHelpers.js';

/** With a bias factor of 1, arbitraries always take their biased branch */
const alwaysBiased = 1;

function expectValidDouble(v: number, ct: DoubleConstraints): void {
  expect(typeof v).toBe('number');
  if (Number.isNaN(v)) {
    expect(ct.noNaN).not.toBe(true);
    return;
  }
  const min = ct.min !== undefined ? ct.min : ct.noDefaultInfinity ? -Number.MAX_VALUE : Number.NEGATIVE_INFINITY;
  const max = ct.max !== undefined ? ct.max : ct.noDefaultInfinity ? Number.MAX_VALUE : Number.POSITIVE_INFINITY;
  const index = doubleToIndex(v); // -0 and +0 have distinct indexes
  expect(index).toBeGreaterThanOrEqual(doubleToIndex(min) + (ct.minExcluded ? 1n : 0n));
  expect(index).toBeLessThanOrEqual(doubleToIndex(max) - (ct.maxExcluded ? 1n : 0n));
  if (ct.noInteger) {
    expect(Number.isInteger(v)).toBe(false);
  }
}

function expectValidFloat(v: number, ct: FloatConstraints): void {
  expect(typeof v).toBe('number');
  if (Number.isNaN(v)) {
    expect(ct.noNaN).not.toBe(true);
    return;
  }
  expect(is32bits(v)).toBe(true);
  const min = ct.min !== undefined ? ct.min : ct.noDefaultInfinity ? -MAX_VALUE_32 : Number.NEGATIVE_INFINITY;
  const max = ct.max !== undefined ? ct.max : ct.noDefaultInfinity ? MAX_VALUE_32 : Number.POSITIVE_INFINITY;
  const index = floatToIndex(v); // -0 and +0 have distinct indexes
  expect(index).toBeGreaterThanOrEqual(floatToIndex(min) + (ct.minExcluded ? 1 : 0));
  expect(index).toBeLessThanOrEqual(floatToIndex(max) - (ct.maxExcluded ? 1 : 0));
  if (ct.noInteger) {
    expect(Number.isInteger(v)).toBe(false);
  }
}

/** Distinct values (-0 and +0 being distinct) produced by numValues calls to generate with a bias factor of 1 */
function biasedValues(arb: Arbitrary<number>, numValues: number): number[] {
  const mrng = new Random(xorshift128plus(42));
  const values: number[] = [];
  for (let index = 0; index !== numValues; ++index) {
    const v = arb.generate(mrng, alwaysBiased).value;
    if (!values.some((known) => Object.is(known, v))) {
      values.push(v);
    }
  }
  return values;
}

function expectToContainAll(values: number[], expected: number[]): void {
  for (const e of expected) {
    expect(
      values.some((v) => Object.is(v, e)),
      `missing ${Object.is(e, -0) ? '-0' : String(e)}`,
    ).toBe(true);
  }
}

describe('floatingPointBiasedValueGenerator', () => {
  it('should only produce values matching the constraints of double', async () =>
    await fc.assert(
      fc.property(doubleConstraints(), fc.noShrink(fc.integer()), (ct, seed) => {
        // Arrange
        const arb = double(ct);
        const mrng = new Random(xorshift128plus(seed));

        // Act / Assert
        for (let index = 0; index !== 50; ++index) {
          const g = arb.generate(mrng, alwaysBiased);
          expectValidDouble(g.value, ct);
          expect(arb.canShrinkWithoutContext(g.value)).toBe(true);
        }
      }),
    ));

  it('should only produce values matching the constraints of float', async () =>
    await fc.assert(
      fc.property(floatConstraints(), fc.noShrink(fc.integer()), (ct, seed) => {
        // Arrange
        const arb = float(ct);
        const mrng = new Random(xorshift128plus(seed));

        // Act / Assert
        for (let index = 0; index !== 50; ++index) {
          const g = arb.generate(mrng, alwaysBiased);
          expectValidFloat(g.value, ct);
          expect(arb.canShrinkWithoutContext(g.value)).toBe(true);
        }
      }),
    ));

  it('should produce the special values of double', () => {
    // Arrange / Act
    const values = biasedValues(double(), 20000);

    // Assert
    expectToContainAll(values, [
      Number.NaN,
      0,
      -0,
      1,
      -1,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      Number.MAX_VALUE,
      -Number.MAX_VALUE,
      Number.MIN_VALUE,
      2 ** -1022,
      0.5,
      -0.5,
      0.1,
      0.2,
      0.3,
      1 / 3,
      2,
      10,
      100,
      Number.EPSILON,
      1 + Number.EPSILON,
      1 - Number.EPSILON / 2,
      Number.MAX_SAFE_INTEGER,
      -Number.MAX_SAFE_INTEGER,
      2 ** 53,
      2 ** 53 + 2,
      2 ** 31 - 1,
      2 ** 31,
      -(2 ** 31),
      2 ** 32,
      1e21,
      1e-7,
    ]);
  });

  it('should produce the special values of float', () => {
    // Arrange / Act
    const values = biasedValues(float(), 20000);

    // Assert
    expectToContainAll(values, [
      Number.NaN,
      0,
      -0,
      1,
      -1,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      MAX_VALUE_32,
      -MAX_VALUE_32,
      MIN_VALUE_32,
      2 ** -126,
      0.5,
      -0.5,
      Math.fround(0.1),
      Math.fround(0.2),
      Math.fround(0.3),
      Math.fround(1 / 3),
      2,
      10,
      100,
      EPSILON_32,
      1 + EPSILON_32,
      1 - EPSILON_32 / 2,
      2 ** 24 - 1,
      -(2 ** 24 - 1),
      2 ** 24,
      2 ** 24 + 2,
      2 ** 31,
      -(2 ** 31),
      2 ** 32,
    ]);
    expect(values.every((v) => is32bits(v))).toBe(true);
  });

  it('should produce integers, decimal numbers and numbers at human scale', () => {
    // Arrange / Act
    const values = biasedValues(double(), 20000);

    // Assert
    expect(values.filter((v) => Number.isInteger(v) && Math.abs(v) >= 2 && Math.abs(v) <= 100).length).toBeGreaterThan(
      50,
    );
    expect(
      values.filter((v) => Number.isInteger(v) && Math.abs(v) > 2 ** 31 && Math.abs(v) < 2 ** 53).length,
    ).toBeGreaterThan(50);
    const twoDecimals = (v: number) => !Number.isInteger(v) && Math.round(v * 100) / 100 === v && Math.abs(v) < 1e5;
    expect(values.filter(twoDecimals).length).toBeGreaterThan(100);
    const humanScale = (v: number) =>
      !Number.isInteger(v) && Math.abs(v) > 1e-3 && Math.abs(v) < 1e6 && !twoDecimals(v);
    expect(values.filter(humanScale).length).toBeGreaterThan(100);
  });

  it('should produce huge values (summing two of them with the same sign overflows) and subnormal values', () => {
    // Arrange / Act
    const doubles = biasedValues(double(), 20000);
    const floats = biasedValues(float(), 20000);

    // Assert
    const hugeDouble = (v: number) => Number.isFinite(v) && Math.abs(v) >= 2 ** 1023 && Math.abs(v) < Number.MAX_VALUE;
    const tinyDouble = (v: number) => v !== 0 && Math.abs(v) < 2 ** -1022 && Math.abs(v) > Number.MIN_VALUE;
    expect(doubles.filter((v) => hugeDouble(v) && v > 0).length).toBeGreaterThan(200);
    expect(doubles.filter((v) => hugeDouble(v) && v < 0).length).toBeGreaterThan(200);
    expect(doubles.filter((v) => tinyDouble(v) && v > 0).length).toBeGreaterThan(50);
    expect(doubles.filter((v) => tinyDouble(v) && v < 0).length).toBeGreaterThan(50);
    expect(doubles.filter((v) => hugeDouble(v) && Number.isFinite(v + v)).length).toBe(0);
    const hugeFloat = (v: number) => Number.isFinite(v) && Math.abs(v) >= 2 ** 127 && Math.abs(v) < MAX_VALUE_32;
    const tinyFloat = (v: number) => v !== 0 && Math.abs(v) < 2 ** -126 && Math.abs(v) > MIN_VALUE_32;
    expect(floats.filter(hugeFloat).length).toBeGreaterThan(200);
    expect(floats.filter(tinyFloat).length).toBeGreaterThan(100);
    expect(floats.filter((v) => hugeFloat(v) && Math.fround(v + v) !== Number.POSITIVE_INFINITY && v > 0).length).toBe(
      0,
    );
  });

  it('should only produce huge or subnormal values within the range', () => {
    // Arrange / Act
    const values = biasedValues(double({ min: 1e300, max: 1.5e308, noNaN: true }), 5000);

    // Assert
    expect(values.every((v) => v >= 1e300 && v <= 1.5e308)).toBe(true);
    expect(values.filter((v) => v >= 2 ** 1023).length).toBeGreaterThan(50);
  });

  it('should produce the bounds, their closest values and the middle of a range without any special value', () => {
    // Arrange / Act
    const values = biasedValues(double({ min: 1000, max: 2000, noNaN: true }), 5000);

    // Assert
    expectToContainAll(values, [1000, 2000, 1500, 1000.0000000000001, 1999.9999999999998]);
    expect(values.every((v) => v >= 1000 && v <= 2000)).toBe(true);
  });

  it('should produce the bounds and the special values of the range', () => {
    // Arrange / Act
    const values = biasedValues(double({ min: 0, max: 1 }), 5000);

    // Assert
    expectToContainAll(values, [0, 1, 0.5, 0.1, Number.NaN, Number.MIN_VALUE, 1 - Number.EPSILON / 2]);
    expect(values.some((v) => Object.is(v, -0))).toBe(false);
  });

  it('should only produce special values that are not integers when integers are rejected', () => {
    // Arrange / Act
    const values = biasedValues(double({ noInteger: true }), 5000);

    // Assert
    expectToContainAll(values, [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0.5, -0.5, 0.1]);
    expect(values.some((v) => Number.isInteger(v))).toBe(false);
  });
});
