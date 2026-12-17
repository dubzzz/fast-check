import { describe, it, expect } from 'vitest';
import { getNthOrLast } from '../../../utils/iterator.js';
import * as fc from 'fast-check';
import { shrinkBigInt, shrinkBigIntMagnitudeFirst } from './ShrinkBigInt.js';

describe('shrinkBigInt', () => {
  it('should always return empty stream when current equals target', async () =>
    await fc.assert(
      fc.property(fc.bigInt(), fc.boolean(), (value, tryAsap) => {
        // Arrange / Act
        const shrinks = [...shrinkBigInt(value, value, tryAsap)];

        // Assert
        expect(shrinks).toHaveLength(0);
      }),
    ));

  it('should always starts stream with target when try asap is requested (when current not target)', async () =>
    await fc.assert(
      fc.property(fc.bigInt(), fc.bigInt(), (current, target) => {
        // Arrange
        fc.pre(current !== target);

        // Act
        const shrinks = [...shrinkBigInt(current, target, true)];

        // Assert
        expect(shrinks).not.toHaveLength(0);
        expect(shrinks[0].value).toBe(target);
        expect(shrinks[0].context).toBe(undefined);
      }),
    ));

  it('should only include values between current and target in the stream', async () =>
    await fc.assert(
      fc.property(fc.bigInt(), fc.bigInt(), fc.boolean(), (current, target, tryAsap) => {
        // Arrange / Act
        const shrinks = [...shrinkBigInt(current, target, tryAsap)];
        const values = shrinks.map((v) => v.value);
        const min = (a: bigint, b: bigint) => (a < b ? a : b);
        const max = (a: bigint, b: bigint) => (a < b ? b : a);

        // Assert
        for (const v of values) {
          expect(v).toBeGreaterThanOrEqual(min(current, target));
          expect(v).toBeLessThanOrEqual(max(current, target));
        }
      }),
    ));

  it('should never include current in the stream', async () =>
    await fc.assert(
      fc.property(fc.bigInt(), fc.bigInt(), fc.boolean(), (current, target, tryAsap) => {
        // Arrange / Act
        const shrinks = [...shrinkBigInt(current, target, tryAsap)];
        const values = shrinks.map((v) => v.value);

        // Assert
        expect(values).not.toContain(current);
      }),
    ));

  it('should never include target in the stream when try asap is not requested', async () =>
    await fc.assert(
      fc.property(fc.bigInt(), fc.bigInt(), (current, target) => {
        // Arrange / Act
        const shrinks = [...shrinkBigInt(current, target, false)];
        const values = shrinks.map((v) => v.value);

        // Assert
        expect(values).not.toContain(target);
      }),
    ));

  it('should always set context to be the value of previous entry in the stream', async () =>
    await fc.assert(
      fc.property(fc.bigInt(), fc.bigInt(), fc.boolean(), (current, target, tryAsap) => {
        // Arrange / Act
        const shrinks = [...shrinkBigInt(current, target, tryAsap)];

        // Assert
        for (let idx = 1; idx < shrinks.length; ++idx) {
          expect(shrinks[idx].context).toBe(shrinks[idx - 1].value);
        }
      }),
    ));

  it('should specify first context of the stream to target if and only if no try asap, undefined otherwise', async () =>
    await fc.assert(
      fc.property(fc.bigInt(), fc.bigInt(), fc.boolean(), (current, target, tryAsap) => {
        // Arrange
        const expectedFirstContext = tryAsap ? undefined : target;

        // Act
        const first = getNthOrLast(shrinkBigInt(current, target, tryAsap), 0);

        // Assert
        if (first !== null) {
          expect(first.context).toBe(expectedFirstContext);
        }
      }),
    ));

  it('should always strictly increase distance from target as we move in the stream', async () =>
    await fc.assert(
      fc.property(fc.bigInt(), fc.bigInt(), fc.boolean(), (current, target, tryAsap) => {
        // Arrange / Act
        const shrinks = [...shrinkBigInt(current, target, tryAsap)];
        const absDiff = (a: bigint, b: bigint): bigint => {
          const result = a - b;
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

describe('shrinkBigIntMagnitudeFirst', () => {
  // current, target and maybe a closest value known not to fail lying between target (included) and current (excluded)
  const shrinkInputs = fc
    .tuple(
      fc.bigInt(),
      fc.bigInt({ min: 0n }),
      fc.option(fc.bigInt({ min: 0n }), { nil: undefined }),
      fc.constantFrom(1n, -1n),
    )
    .filter(([, distance, passingDistance]) => passingDistance === undefined || passingDistance < distance)
    .map(([target, distance, passingDistance, sign]) => ({
      current: target + sign * distance,
      target,
      closestPassing: passingDistance !== undefined ? target + sign * passingDistance : undefined,
    }));
  const abs = (n: bigint) => (n < 0n ? -n : n);
  const sign = (n: bigint) => (n < 0n ? -1n : n > 0n ? 1n : 0n);
  const bitLength = (n: bigint) => (n === 0n ? 0 : n.toString(2).length);

  it('should start with target then keep only the highest bits of the distance to target, when far from it', () => {
    // Arrange / Act
    const shrinks = [...shrinkBigIntMagnitudeFirst(10n ** 18n, 0n, undefined).take(7)];

    // Assert
    // 10n**18n has 60 bits: we keep 30, then 45, then 52, then 56 of them, then we bisect on the value
    expect(shrinks.map((v) => [v.value, v.context])).toEqual([
      [0n, undefined],
      [931322574n, 0n],
      [30517578125000n, 931322574n],
      [3906250000000000n, 30517578125000n],
      [62500000000000000n, 3906250000000000n],
      [531250000000000000n, 62500000000000000n],
      [765625000000000000n, 531250000000000000n],
    ]);
  });

  it('should produce the same stream as shrinkBigInt when bit lengths of both bounds differ by less than 6', async () =>
    await fc.assert(
      fc.property(shrinkInputs, ({ current, target, closestPassing }) => {
        // Arrange
        const passingDistance = closestPassing !== undefined ? abs(closestPassing - target) : 0n;
        fc.pre(bitLength(abs(current - target)) - bitLength(passingDistance) < 6);
        const expectedShrinks =
          closestPassing !== undefined
            ? shrinkBigInt(current, closestPassing, false)
            : shrinkBigInt(current, target, true);

        // Act
        const shrinks = shrinkBigIntMagnitudeFirst(current, target, closestPassing);

        // Assert
        expect([...shrinks]).toEqual([...expectedShrinks]);
      }),
    ));

  it('should only include values strictly between the closest passing value and current, after target', async () =>
    await fc.assert(
      fc.property(shrinkInputs, ({ current, target, closestPassing }) => {
        // Arrange / Act
        const shrinks = [...shrinkBigIntMagnitudeFirst(current, target, closestPassing)];
        const values = shrinks.map((v) => v.value);

        // Assert
        const lowerBound = closestPassing !== undefined ? closestPassing : target;
        if (closestPassing === undefined && current !== target) {
          expect(values[0]).toBe(target);
          values.shift();
        }
        for (const v of values) {
          expect(abs(v - target)).toBeGreaterThan(abs(lowerBound - target));
          expect(abs(v - target)).toBeLessThan(abs(current - target));
          expect(sign(v - target)).toBe(sign(current - target));
        }
      }),
    ));

  it('should set the context of each value to the previous value of the stream, the first one to closestPassing', async () =>
    await fc.assert(
      fc.property(shrinkInputs, ({ current, target, closestPassing }) => {
        // Arrange / Act
        const shrinks = [...shrinkBigIntMagnitudeFirst(current, target, closestPassing)];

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
        const shrinks = [...shrinkBigIntMagnitudeFirst(current, target, closestPassing)];

        // Assert
        for (let idx = 1; idx < shrinks.length; ++idx) {
          const previousDistance = abs(shrinks[idx - 1].value - target);
          const currentDistance = abs(shrinks[idx].value - target);
          expect(currentDistance).toBeGreaterThan(previousDistance);
        }
      }),
    ));

  it('should build a mirrored stream if we negate all the values', async () =>
    await fc.assert(
      fc.property(shrinkInputs, ({ current, target, closestPassing }) => {
        // Arrange / Act
        const shrinks = [...shrinkBigIntMagnitudeFirst(current, target, closestPassing)];
        const shrinksNegate = [
          ...shrinkBigIntMagnitudeFirst(-current, -target, closestPassing !== undefined ? -closestPassing : undefined),
        ];

        // Assert
        expect(shrinksNegate.map((v) => -v.value)).toEqual(shrinks.map((v) => v.value));
      }),
    ));

  it('should produce the same stream as shrinkBigInt when closestPassing does not lie between target and current', async () =>
    await fc.assert(
      fc.property(fc.bigInt(), fc.bigInt(), fc.bigInt(), (current, target, closestPassing) => {
        // Arrange
        const passingOnOtherSide = (closestPassing - target) * sign(current - target) < 0n;
        fc.pre(passingOnOtherSide || abs(closestPassing - target) >= abs(current - target));

        // Act
        const shrinks = shrinkBigIntMagnitudeFirst(current, target, closestPassing);

        // Assert
        expect([...shrinks]).toEqual([...shrinkBigInt(current, closestPassing, false)]);
      }),
    ));
});
