import { describe, it, expect } from 'vitest';
import { getNthOrLast } from '../../../utils/iterator.js';
import * as fc from 'fast-check';
import { shrinkInteger, shrinkIntegerMagnitudeFirst } from './ShrinkInteger.js';

describe('shrinkInteger', () => {
  it('should always return empty stream when current equals target', async () =>
    await fc.assert(
      fc.property(fc.maxSafeInteger(), fc.boolean(), (value, tryAsap) => {
        // Arrange / Act
        const shrinks = [...shrinkInteger(value, value, tryAsap)];

        // Assert
        expect(shrinks).toHaveLength(0);
      }),
    ));

  it('should always starts stream with target when try asap is requested (when current not target)', async () =>
    await fc.assert(
      fc.property(fc.maxSafeInteger(), fc.maxSafeInteger(), (current, target) => {
        // Arrange
        fc.pre(current !== target);

        // Act
        const shrinks = [...shrinkInteger(current, target, true)];

        // Assert
        expect(shrinks).not.toHaveLength(0);
        expect(shrinks[0].value).toBe(target);
        expect(shrinks[0].context).toBe(undefined);
      }),
    ));

  it('should only include values between current and target in the stream', async () =>
    await fc.assert(
      fc.property(fc.maxSafeInteger(), fc.maxSafeInteger(), fc.boolean(), (current, target, tryAsap) => {
        // Arrange / Act
        const shrinks = [...shrinkInteger(current, target, tryAsap)];
        const values = shrinks.map((v) => v.value);

        // Assert
        for (const v of values) {
          expect(v).toBeGreaterThanOrEqual(Math.min(current, target));
          expect(v).toBeLessThanOrEqual(Math.max(current, target));
        }
      }),
    ));

  it('should never include current in the stream', async () =>
    await fc.assert(
      fc.property(fc.maxSafeInteger(), fc.maxSafeInteger(), fc.boolean(), (current, target, tryAsap) => {
        // Arrange / Act
        const shrinks = [...shrinkInteger(current, target, tryAsap)];
        const values = shrinks.map((v) => v.value);

        // Assert
        expect(values).not.toContain(current);
      }),
    ));

  it('should never include target in the stream when try asap is not requested', async () =>
    await fc.assert(
      fc.property(fc.maxSafeInteger(), fc.maxSafeInteger(), (current, target) => {
        // Arrange / Act
        const shrinks = [...shrinkInteger(current, target, false)];
        const values = shrinks.map((v) => v.value);

        // Assert
        expect(values).not.toContain(target);
      }),
    ));

  it('should always set context to be the value of previous entry in the stream', async () =>
    await fc.assert(
      fc.property(fc.maxSafeInteger(), fc.maxSafeInteger(), fc.boolean(), (current, target, tryAsap) => {
        // Arrange / Act
        const shrinks = [...shrinkInteger(current, target, tryAsap)];

        // Assert
        for (let idx = 1; idx < shrinks.length; ++idx) {
          expect(shrinks[idx].context).toBe(shrinks[idx - 1].value);
        }
      }),
    ));

  it('should specify first context of the stream to target if and only if no try asap, undefined otherwise', async () =>
    await fc.assert(
      fc.property(fc.maxSafeInteger(), fc.maxSafeInteger(), fc.boolean(), (current, target, tryAsap) => {
        // Arrange
        const expectedFirstContext = tryAsap ? undefined : target;

        // Act
        const first = getNthOrLast(shrinkInteger(current, target, tryAsap), 0);

        // Assert
        if (first !== null) {
          expect(first.context).toBe(expectedFirstContext);
        }
      }),
    ));

  it('should always strictly increase distance from target as we move in the stream', async () =>
    await fc.assert(
      fc.property(fc.maxSafeInteger(), fc.maxSafeInteger(), fc.boolean(), (current, target, tryAsap) => {
        // Arrange / Act
        const shrinks = [...shrinkInteger(current, target, tryAsap)];
        const absDiff = (a: number, b: number): bigint => {
          const result = BigInt(a) - BigInt(b);
          return result >= 0 ? result : -result;
        };

        // Assert
        for (let idx = 1; idx < shrinks.length; ++idx) {
          const previousDistance = absDiff(shrinks[idx - 1].value, target);
          const currentDistance = absDiff(shrinks[idx].value, target);
          expect(currentDistance).toBeGreaterThan(previousDistance);
        }
      }),
    ));
});

describe('shrinkIntegerMagnitudeFirst', () => {
  // current, target and maybe a closest value known not to fail lying between target (included) and current (excluded)
  const shrinkInputs = fc
    .tuple(
      fc.integer({ min: -(2 ** 50), max: 2 ** 50 }),
      fc.nat(2 ** 50),
      fc.option(fc.nat(2 ** 50), { nil: undefined }),
      fc.constantFrom(1, -1),
    )
    .filter(([, distance, passingDistance]) => passingDistance === undefined || passingDistance < distance)
    .map(([target, distance, passingDistance, sign]) => ({
      current: target + sign * distance,
      target,
      closestPassing: passingDistance !== undefined ? target + sign * passingDistance : undefined,
    }));
  const bitLength = (n: number) => (n === 0 ? 0 : n.toString(2).length);

  it('should start with target then keep only the highest bits of the distance to target, when far from it', () => {
    // Arrange / Act
    const shrinks = [...shrinkIntegerMagnitudeFirst(1_000_000_000, 0, undefined).take(6)];

    // Assert
    // 1_000_000_000 has 30 bits: we keep 15, then 22, then 26 of them, then we bisect on the value
    expect(shrinks.map((v) => [v.value, v.context])).toEqual([
      [0, undefined],
      [30517, 0],
      [3906250, 30517],
      [62500000, 3906250],
      [531250000, 62500000],
      [765625000, 531250000],
    ]);
  });

  it('should produce the same stream as shrinkInteger when bit lengths of both bounds differ by less than 6', async () =>
    await fc.assert(
      fc.property(shrinkInputs, ({ current, target, closestPassing }) => {
        // Arrange
        const passingDistance = closestPassing !== undefined ? Math.abs(closestPassing - target) : 0;
        fc.pre(bitLength(Math.abs(current - target)) - bitLength(passingDistance) < 6);
        const expectedShrinks =
          closestPassing !== undefined
            ? shrinkInteger(current, closestPassing, false)
            : shrinkInteger(current, target, true);

        // Act
        const shrinks = shrinkIntegerMagnitudeFirst(current, target, closestPassing);

        // Assert
        expect([...shrinks]).toEqual([...expectedShrinks]);
      }),
    ));

  it('should only include values strictly between the closest passing value and current, after target', async () =>
    await fc.assert(
      fc.property(shrinkInputs, ({ current, target, closestPassing }) => {
        // Arrange / Act
        const shrinks = [...shrinkIntegerMagnitudeFirst(current, target, closestPassing)];
        const values = shrinks.map((v) => v.value);

        // Assert
        const lowerBound = closestPassing !== undefined ? closestPassing : target;
        if (closestPassing === undefined && current !== target) {
          expect(values[0]).toBe(target);
          values.shift();
        }
        for (const v of values) {
          expect(Math.abs(v - target)).toBeGreaterThan(Math.abs(lowerBound - target));
          expect(Math.abs(v - target)).toBeLessThan(Math.abs(current - target));
          expect(Math.sign(v - target)).toBe(Math.sign(current - target));
        }
      }),
    ));

  it('should set the context of each value to the previous value of the stream, the first one to closestPassing', async () =>
    await fc.assert(
      fc.property(shrinkInputs, ({ current, target, closestPassing }) => {
        // Arrange / Act
        const shrinks = [...shrinkIntegerMagnitudeFirst(current, target, closestPassing)];

        // Assert
        if (shrinks.length !== 0) {
          expect(shrinks[0].context).toBe(closestPassing);
        }
        for (let idx = 1; idx < shrinks.length; ++idx) {
          expect(shrinks[idx].context).toBe(shrinks[idx - 1].value);
        }
      }),
    ));

  it('should always strictly increase distance from target as we move in the stream', async () =>
    await fc.assert(
      fc.property(shrinkInputs, ({ current, target, closestPassing }) => {
        // Arrange / Act
        const shrinks = [...shrinkIntegerMagnitudeFirst(current, target, closestPassing)];

        // Assert
        for (let idx = 1; idx < shrinks.length; ++idx) {
          const previousDistance = Math.abs(shrinks[idx - 1].value - target);
          const currentDistance = Math.abs(shrinks[idx].value - target);
          expect(currentDistance).toBeGreaterThan(previousDistance);
        }
      }),
    ));

  it('should build a mirrored stream if we negate all the values', async () =>
    await fc.assert(
      fc.property(shrinkInputs, ({ current, target, closestPassing }) => {
        // Arrange
        const negate = (v: number) => (v !== 0 ? -v : 0); // !==0 to avoid -0

        // Act
        const shrinks = [...shrinkIntegerMagnitudeFirst(current, target, closestPassing)];
        const shrinksNegate = [
          ...shrinkIntegerMagnitudeFirst(
            negate(current),
            negate(target),
            closestPassing !== undefined ? negate(closestPassing) : undefined,
          ),
        ];

        // Assert
        expect(shrinksNegate.map((v) => negate(v.value))).toEqual(shrinks.map((v) => v.value));
      }),
    ));

  it('should produce the same stream as shrinkInteger when closestPassing does not lie between target and current', async () =>
    await fc.assert(
      fc.property(fc.maxSafeInteger(), fc.maxSafeInteger(), fc.maxSafeInteger(), (current, target, closestPassing) => {
        // Arrange
        const passingOnOtherSide = (closestPassing - target) * Math.sign(current - target) < 0;
        fc.pre(passingOnOtherSide || Math.abs(closestPassing - target) >= Math.abs(current - target));

        // Act
        const shrinks = shrinkIntegerMagnitudeFirst(current, target, closestPassing);

        // Assert
        expect([...shrinks]).toEqual([...shrinkInteger(current, closestPassing, false)]);
      }),
    ));

  it('should produce the same stream as shrinkInteger when the distance to target is not a safe integer', () => {
    // Arrange
    const current = 4489181317763721;
    const target = -5692628479909134;

    // Act
    const shrinks = shrinkIntegerMagnitudeFirst(current, target, undefined);

    // Assert
    expect([...shrinks]).toEqual([...shrinkInteger(current, target, true)]);
  });
});
