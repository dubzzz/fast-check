import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { xorshift128plus } from 'pure-rand/generator/xorshift128plus';
import type { BiasedIntegerModes } from './BiasedIntegerModes.js';
import {
  biasedBigIntPoint,
  biasedIntegerPoint,
  biasedPointIndex,
  buildBiasedBigIntModes,
  buildBiasedBigIntPoints,
  buildBiasedIntegerModes,
  buildBiasedIntegerPoints,
  DefaultedMax,
  DefaultedMin,
  generateBiasedBigInt,
  generateBiasedInteger,
  legacyRangeIndex,
} from './BiasedIntegerModes.js';
import { Random } from '../../../random/generator/Random.js';
import { fakeRandom } from '../../__test-helpers__/RandomHelpers.js';

const weightingArb = fc.constantFrom('iid', 'stratified') as fc.Arbitrary<'iid' | 'stratified'>;

/** Ranges of integers: either any or made of a few values, min strictly below max */
const integerRangeArb = fc
  .oneof(
    fc.tuple(fc.maxSafeInteger(), fc.maxSafeInteger()),
    fc.tuple(fc.integer({ min: -1000, max: 1000 }), fc.nat({ max: 300 })).map(([min, gap]) => [min, min + gap]),
    fc.constantFrom(
      [-0x80000000, 0x7fffffff],
      [0, 0x7fffffff],
      [0, 0xffffffff],
      [Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER],
      [0, Number.MAX_SAFE_INTEGER],
    ),
  )
  .filter(([a, b]) => a !== b)
  .map(([a, b]) => (a < b ? { min: a, max: b } : { min: b, max: a }));

/** Ranges of bigints: either any or made of a few values, min strictly below max */
const bigIntRangeArb = fc
  .oneof(
    fc.tuple(fc.bigInt(), fc.bigInt()),
    fc
      .tuple(fc.bigInt({ min: -1000n, max: 1000n }), fc.bigInt({ min: 0n, max: 300n }))
      .map(([min, gap]) => [min, min + gap]),
    fc.constantFrom([-(1n << 63n), (1n << 63n) - 1n], [0n, (1n << 64n) - 1n], [-(1n << 255n), (1n << 255n) - 1n]),
  )
  .filter(([a, b]) => a !== b)
  .map(([a, b]) => (a < b ? { min: a, max: b } : { min: b, max: a }));

const defaultedBoundsArb = fc.constantFrom(0, DefaultedMin, DefaultedMax, DefaultedMin | DefaultedMax);

/** Selectors of mode: uniform between 0 (included) and 1 (excluded) */
const selectorArb = fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true });

/** Number of families of boundaries of each type */
const NumIntegerFamilies = 3;
const NumBigIntFamilies = 1;

/** Mode decoded from the layout of the other modes */
type DecodedMode = {
  kind: 'boundaries' | 'magnitude' | 'range';
  /** First selector owned by the mode */
  lower: number;
  /** Upper limit (excluded) of the selectors owned by the mode */
  upper: number;
  /** boundaries: index of the family; range: index of its smallest value in the values */
  index: number;
  /** boundaries: index of the first value in the family; magnitude: number of buckets above the target */
  first: number;
  /** boundaries: number of values; magnitude: number of buckets below the target */
  second: number;
};

/** Decode the layout of the other modes: boundaries, magnitudes and ranges in the order of their selectors */
function decodeLayout(layout: readonly number[], numFamilies: number): DecodedMode[] {
  const modes: DecodedMode[] = [];
  let lower = layout[0];
  let cursor = 1;
  for (let family = 0; family !== numFamilies; ++family, cursor += 3) {
    modes.push({
      kind: 'boundaries',
      lower,
      upper: layout[cursor],
      index: family,
      first: layout[cursor + 1],
      second: layout[cursor + 2],
    });
    lower = layout[cursor];
  }
  modes.push({
    kind: 'magnitude',
    lower,
    upper: layout[cursor],
    index: -1,
    first: layout[cursor + 1],
    second: layout[cursor + 2],
  });
  lower = layout[cursor];
  cursor += 3;
  for (let range = 0; range !== 3; ++range, cursor += 2) {
    modes.push({ kind: 'range', lower, upper: layout[cursor], index: layout[cursor + 1], first: 0, second: 0 });
    lower = Math.max(lower, layout[cursor]);
  }
  return modes;
}

/** Values of the modes of integers: they follow the layout */
function integerValues(modes: BiasedIntegerModes): number[] {
  return modes.slice(1 + 3 * NumIntegerFamilies + 3 + 3 * 2);
}

/** Middle selector of the sub-choice of a mode */
function selectorFor(mode: DecodedMode, choice: number, count: number): number {
  return mode.lower + ((choice + 0.5) * (mode.upper - mode.lower)) / count;
}

/** Readable description of the biased branch of integers, for snapshots */
function describeIntegerModes(min: number, max: number, weighting: 'iid' | 'stratified'): string {
  const pointLimits = buildBiasedIntegerPoints(min, max, weighting);
  const lines: string[] = [];
  let lower = 0;
  for (let index = 0; index !== pointLimits.length; ++index) {
    if (pointLimits[index] > lower) {
      lines.push(`${(100 * (pointLimits[index] - lower)).toFixed(2)}%: ${biasedIntegerPoint(index, min, max)}`);
    }
    lower = pointLimits[index];
  }
  if (min === max) {
    return lines.join('\n');
  }
  const modes = buildBiasedIntegerModes(min, max, pointLimits, weighting);
  const values = integerValues(modes);
  const { instance: mrng } = fakeRandom();
  for (const mode of decodeLayout(modes, NumIntegerFamilies)) {
    const share = `${(100 * (mode.upper - mode.lower)).toFixed(2)}%`;
    if (mode.upper <= mode.lower) {
      continue;
    }
    switch (mode.kind) {
      case 'boundaries': {
        const first = generateBiasedInteger(modes, selectorFor(mode, 0, mode.second), mrng);
        const last = generateBiasedInteger(modes, selectorFor(mode, mode.second - 1, mode.second), mrng);
        lines.push(`${share}: one of ${mode.second} boundaries from ${first} to ${last}`);
        break;
      }
      case 'magnitude':
        lines.push(
          `${share}: one of ${mode.first + mode.second} magnitudes (${mode.first} above, ${mode.second} below)`,
        );
        break;
      default:
        lines.push(`${share}: any of ${values[mode.index]}..${values[mode.index + 1]}`);
        break;
    }
  }
  return lines.join('\n');
}

describe('buildBiasedIntegerPoints', () => {
  it('should give selectors to the exact values in range not already produced by a previous one', async () =>
    await fc.assert(
      fc.property(integerRangeArb, weightingArb, ({ min, max }, weighting) => {
        // Arrange
        const values = Array.from({ length: 7 }, (_, index) => biasedIntegerPoint(index, min, max));

        // Act
        const pointLimits = buildBiasedIntegerPoints(min, max, weighting);

        // Assert
        expect(pointLimits).toHaveLength(7);
        expect(pointLimits[0]).toBeGreaterThan(0); // the target always owns selectors
        let lower = 0;
        for (let index = 0; index !== values.length; ++index) {
          const newValueInRange =
            values[index] >= min && values[index] <= max && values.indexOf(values[index]) === index;
          if (!newValueInRange) {
            expect(pointLimits[index]).toBe(lower); // no selector for values out of range or already produced
          } else if (weighting === 'iid') {
            expect(pointLimits[index]).toBeGreaterThan(lower); // the default weighting has a share for each value
          }
          expect(pointLimits[index]).toBeGreaterThanOrEqual(lower);
          lower = pointLimits[index];
        }
        expect(lower).toBeLessThan(1); // other modes always own selectors
      }),
    ));

  it('should start with the target of the shrinker, then the bounds and the neighbours of the target', () => {
    // Arrange / Act
    const values = Array.from({ length: 7 }, (_, index) => biasedIntegerPoint(index, -10, 100));

    // Assert
    expect(values).toEqual([0, -10, 100, -1, 1, -9, 99]);
    expect(biasedIntegerPoint(0, 5, 100)).toBe(5);
    expect(biasedIntegerPoint(0, -100, -5)).toBe(-5);
  });

  it('should give all the selectors to the target when min equals max', async () =>
    await fc.assert(
      fc.property(fc.maxSafeInteger(), weightingArb, (value, weighting) => {
        // Arrange / Act
        const pointLimits = buildBiasedIntegerPoints(value, value, weighting);

        // Assert
        expect(pointLimits).toEqual([1, 1, 1, 1, 1, 1, 1]);
        expect(biasedIntegerPoint(0, value, value)).toBe(value);
      }),
    ));

  it('should give the same selectors to the target whatever the range', async () =>
    await fc.assert(
      fc.property(integerRangeArb, integerRangeArb, weightingArb, (rangeA, rangeB, weighting) => {
        // Arrange / Act
        const pointLimitsA = buildBiasedIntegerPoints(rangeA.min, rangeA.max, weighting);
        const pointLimitsB = buildBiasedIntegerPoints(rangeB.min, rangeB.max, weighting);

        // Assert
        expect(pointLimitsA[0]).toBe(pointLimitsB[0]);
        expect(pointLimitsA[0]).toBeGreaterThan(0);
      }),
    ));

  it('should give the same selectors as bigints for the same range', async () =>
    await fc.assert(
      fc.property(integerRangeArb, weightingArb, ({ min, max }, weighting) => {
        // Arrange / Act
        const pointLimits = buildBiasedIntegerPoints(min, max, weighting);
        const bigIntPointLimits = buildBiasedBigIntPoints(BigInt(min), BigInt(max), 0, weighting);

        // Assert
        expect(pointLimits).toEqual(bigIntPointLimits);
      }),
    ));
});

describe('biasedPointIndex', () => {
  it('should find the first exact value whose limit is above the selector', async () =>
    await fc.assert(
      fc.property(integerRangeArb, weightingArb, selectorArb, ({ min, max }, weighting, selector) => {
        // Arrange
        const pointLimits = buildBiasedIntegerPoints(min, max, weighting);

        // Act
        const index = biasedPointIndex(pointLimits, selector);

        // Assert
        if (selector >= pointLimits[6]) {
          expect(index).toBe(-1);
        } else {
          expect(selector).toBeLessThan(pointLimits[index]);
          expect(selector).toBeGreaterThanOrEqual(index === 0 ? 0 : pointLimits[index - 1]);
        }
      }),
    ));
});

describe('buildBiasedIntegerModes', () => {
  it('should split the selectors left by the exact values between the other modes', async () =>
    await fc.assert(
      fc.property(integerRangeArb, weightingArb, ({ min, max }, weighting) => {
        // Arrange
        const pointLimits = buildBiasedIntegerPoints(min, max, weighting);

        // Act
        const modes = decodeLayout(buildBiasedIntegerModes(min, max, pointLimits, weighting), NumIntegerFamilies);

        // Assert
        expect(modes[0].lower).toBe(pointLimits[6]);
        for (const mode of modes) {
          expect(mode.upper).toBeGreaterThanOrEqual(mode.lower);
        }
        expect(modes[modes.length - 1].upper).toBe(1);
        // values close to the target always get selectors: they are the ones combining best between arbitraries
        const nearTarget = modes.find((mode) => mode.kind === 'range')!;
        expect(nearTarget.upper).toBeGreaterThan(nearTarget.lower);
      }),
    ));

  it('should only build modes fitting in the range', async () =>
    await fc.assert(
      fc.property(integerRangeArb, weightingArb, ({ min, max }, weighting) => {
        // Arrange
        const pointLimits = buildBiasedIntegerPoints(min, max, weighting);
        const { instance: mrng, nextInt } = fakeRandom();
        nextInt.mockImplementation((from, to) => {
          expect(from).toBeLessThanOrEqual(to);
          return from;
        });

        // Act
        const biasedModes = buildBiasedIntegerModes(min, max, pointLimits, weighting);
        const values = integerValues(biasedModes);

        // Assert
        for (const mode of decodeLayout(biasedModes, NumIntegerFamilies)) {
          if (mode.upper <= mode.lower) {
            continue; // mode not applicable to the range
          }
          switch (mode.kind) {
            case 'boundaries':
              expect(mode.second).toBeGreaterThanOrEqual(1);
              for (let choice = 0; choice !== mode.second; ++choice) {
                const value = generateBiasedInteger(biasedModes, selectorFor(mode, choice, mode.second), mrng);
                expect(value).toBeGreaterThan(min + 1); // never colliding with exact values
                expect(value).toBeLessThan(max - 1);
                expect(Math.abs(value)).toBeGreaterThan(1);
              }
              break;
            case 'magnitude':
              expect(mode.first + mode.second).toBeGreaterThanOrEqual(1);
              break;
            default:
              expect(values[mode.index]).toBeGreaterThanOrEqual(min);
              expect(values[mode.index + 1]).toBeGreaterThanOrEqual(values[mode.index]);
              expect(values[mode.index + 1]).toBeLessThanOrEqual(max);
              break;
          }
        }
      }),
    ));

  it('should be a pure function of the range not altered by generations', async () =>
    await fc.assert(
      fc.property(integerRangeArb, weightingArb, fc.array(selectorArb), ({ min, max }, weighting, selectors) => {
        // Arrange
        const pointLimits = buildBiasedIntegerPoints(min, max, weighting);
        const biasedModes = buildBiasedIntegerModes(min, max, pointLimits, weighting);
        const mrng = new Random(xorshift128plus(42));

        // Act
        for (const selector of selectors) {
          if (biasedPointIndex(pointLimits, selector) === -1) {
            generateBiasedInteger(biasedModes, selector, mrng);
          }
        }

        // Assert
        expect(pointLimits).toEqual(buildBiasedIntegerPoints(min, max, weighting));
        expect(biasedModes).toEqual(
          buildBiasedIntegerModes(min, max, buildBiasedIntegerPoints(min, max, weighting), weighting),
        );
      }),
    ));

  it('should build the expected modes for 32-bit signed integers', () => {
    // Arrange / Act / Assert
    expect(describeIntegerModes(-0x80000000, 0x7fffffff, 'iid')).toMatchInlineSnapshot(`
      "12.00%: 0
      7.50%: -2147483648
      7.50%: 2147483647
      6.00%: -1
      6.00%: 1
      1.20%: -2147483647
      1.20%: 2147483646
      7.00%: one of 30 boundaries from -16777217 to 16777217
      2.50%: one of 36 boundaries from -1000000000 to 1000000000
      8.93%: one of 54 magnitudes (27 above, 27 below)
      37.20%: any of -31..30
      1.49%: any of 2147483617..2147483647
      1.49%: any of -2147483648..-2147483617"
    `);
  });

  it('should build the expected modes for 32-bit signed integers when selectors are stratified', () => {
    // Arrange / Act / Assert
    expect(describeIntegerModes(-0x80000000, 0x7fffffff, 'stratified')).toMatchInlineSnapshot(`
      "5.88%: 0
      2.94%: -2147483648
      2.94%: 2147483647
      2.94%: -1
      2.94%: 1
      5.88%: one of 30 boundaries from -16777217 to 16777217
      5.88%: one of 36 boundaries from -1000000000 to 1000000000
      32.09%: one of 54 magnitudes (27 above, 27 below)
      19.25%: any of -31..30
      9.63%: any of 2147483617..2147483647
      9.63%: any of -2147483648..-2147483617"
    `);
  });

  it('should build the expected modes for 31-bit natural numbers', () => {
    // Arrange / Act / Assert
    expect(describeIntegerModes(0, 0x7fffffff, 'iid')).toMatchInlineSnapshot(`
      "12.00%: 0
      7.50%: 2147483647
      6.00%: 1
      1.20%: 2147483646
      7.00%: one of 15 boundaries from 127 to 16777217
      2.50%: one of 18 boundaries from 9 to 1000000000
      11.96%: one of 26 magnitudes (26 above, 0 below)
      49.84%: any of 0..30
      1.99%: any of 2147483617..2147483647"
    `);
  });

  it('should build the expected modes for safe integers', () => {
    // Arrange / Act / Assert
    expect(describeIntegerModes(Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER, 'iid')).toMatchInlineSnapshot(`
      "12.00%: 0
      7.50%: -9007199254740991
      7.50%: 9007199254740991
      6.00%: -1
      6.00%: 1
      1.20%: -9007199254740990
      1.20%: 9007199254740990
      11.00%: one of 12 boundaries from -4294967297 to 4294967297
      7.00%: one of 30 boundaries from -16777217 to 16777217
      2.50%: one of 60 boundaries from -1000000000000000 to 1000000000000000
      6.93%: one of 98 magnitudes (49 above, 49 below)
      28.86%: any of -52..52
      1.15%: any of 9007199254740939..9007199254740991
      1.15%: any of -9007199254740991..-9007199254740939"
    `);
  });

  it('should build the expected modes for a percentage', () => {
    // Arrange / Act / Assert
    expect(describeIntegerModes(0, 100, 'iid')).toMatchInlineSnapshot(`
      "12.00%: 0
      12.06%: 100
      6.00%: 1
      5.68%: 99
      2.50%: one of 2 boundaries from 9 to 10
      2.72%: one of 2 magnitudes (2 above, 0 below)
      56.76%: any of 0..6
      2.27%: any of 94..100"
    `);
  });

  it('should build the expected modes for a range of four values', () => {
    // Arrange / Act / Assert
    expect(describeIntegerModes(0, 3, 'iid')).toMatchInlineSnapshot(`
      "12.00%: 0
      13.01%: 3
      6.00%: 1
      6.61%: 2
      59.98%: any of 0..1
      2.40%: any of 2..3"
    `);
  });
});

describe('generateBiasedInteger', () => {
  it('should only generate integers of the range, with at most one random draw', async () =>
    await fc.assert(
      fc.property(
        integerRangeArb,
        weightingArb,
        selectorArb,
        fc.integer(),
        ({ min, max }, weighting, selector, seed) => {
          // Arrange
          const pointLimits = buildBiasedIntegerPoints(min, max, weighting);
          fc.pre(selector >= pointLimits[6]);
          const biasedModes = buildBiasedIntegerModes(min, max, pointLimits, weighting);
          const { instance: mrng, nextInt } = fakeRandom();
          const source = new Random(xorshift128plus(seed));
          nextInt.mockImplementation((from, to) => source.nextInt(from, to));

          // Act
          const out = generateBiasedInteger(biasedModes, selector, mrng);

          // Assert
          expect(Number.isInteger(out)).toBe(true);
          expect(Object.is(out, -0)).toBe(false);
          expect(out).toBeGreaterThanOrEqual(min);
          expect(out).toBeLessThanOrEqual(max);
          expect(nextInt.mock.calls.length).toBeLessThanOrEqual(1);
        },
      ),
    ));

  it('should fallback to the last mode for selectors not strictly below 1', async () =>
    await fc.assert(
      fc.property(integerRangeArb, weightingArb, fc.integer(), ({ min, max }, weighting, seed) => {
        // Arrange
        const pointLimits = buildBiasedIntegerPoints(min, max, weighting);
        const biasedModes = buildBiasedIntegerModes(min, max, pointLimits, weighting);
        const mrng = new Random(xorshift128plus(seed));

        // Act
        const out = generateBiasedInteger(biasedModes, 1, mrng);

        // Assert
        expect(Number.isInteger(out)).toBe(true);
        expect(out).toBeGreaterThanOrEqual(min);
        expect(out).toBeLessThanOrEqual(max);
      }),
    ));

  it('should offer all the values of a family of boundaries to evenly spread selectors', async () =>
    await fc.assert(
      fc.property(integerRangeArb, weightingArb, ({ min, max }, weighting) => {
        // Arrange
        const pointLimits = buildBiasedIntegerPoints(min, max, weighting);
        const biasedModes = buildBiasedIntegerModes(min, max, pointLimits, weighting);
        const { instance: mrng, nextInt } = fakeRandom();

        for (const mode of decodeLayout(biasedModes, NumIntegerFamilies)) {
          if (mode.kind !== 'boundaries' || mode.upper <= mode.lower) {
            continue;
          }

          // Act
          const out: number[] = [];
          for (let choice = 0; choice !== mode.second; ++choice) {
            out.push(generateBiasedInteger(biasedModes, selectorFor(mode, choice, mode.second), mrng));
          }

          // Assert
          expect(new Set(out).size).toBe(mode.second); // each value of the family in range, once
          expect([...out].sort((a, b) => a - b)).toEqual(out); // in ascending order
        }
        expect(nextInt).not.toHaveBeenCalled();
      }),
    ));

  it('should offer all the magnitudes on both sides of the target to evenly spread selectors', async () =>
    await fc.assert(
      fc.property(integerRangeArb, weightingArb, fc.nat(), ({ min, max }, weighting, mod) => {
        // Arrange
        const pointLimits = buildBiasedIntegerPoints(min, max, weighting);
        const biasedModes = buildBiasedIntegerModes(min, max, pointLimits, weighting);
        const mode = decodeLayout(biasedModes, NumIntegerFamilies).find((mode) => mode.kind === 'magnitude')!;
        fc.pre(mode.upper > mode.lower);
        const numBuckets = mode.first + mode.second;
        const target = biasedIntegerPoint(0, min, max);
        const { instance: mrng, nextInt } = fakeRandom();
        nextInt.mockImplementation((from, to) => from + (mod % (to - from + 1)));

        // Act
        const out: number[] = [];
        for (let bucket = 0; bucket !== numBuckets; ++bucket) {
          out.push(generateBiasedInteger(biasedModes, selectorFor(mode, bucket, numBuckets), mrng));
        }

        // Assert
        expect(nextInt).toHaveBeenCalledTimes(numBuckets);
        const seenAbove: number[] = [];
        const seenBelow: number[] = [];
        for (let bucket = 0; bucket !== numBuckets; ++bucket) {
          const [smallest, largest] = nextInt.mock.calls[bucket];
          const distance = nextInt.mock.results[bucket].value;
          const bits = smallest.toString(2).length;
          expect(smallest.toString(2)).toMatch(/^10*$/); // smallest distance for a given number of bits
          expect(bits).toBeGreaterThanOrEqual(2); // distances of one are already covered by exact values
          expect(largest).toBeGreaterThanOrEqual(smallest);
          expect(largest).toBeLessThan(2 * smallest);
          const above = out[bucket] > target;
          expect(out[bucket]).toBe(above ? target + distance : target - distance);
          expect(largest).toBeLessThanOrEqual(above ? max - 1 - target : target - min - 1);
          (above ? seenAbove : seenBelow).push(bits);
        }
        // each side sees each of its numbers of bits once: from small magnitudes to large ones
        expect(seenAbove).toEqual(Array.from({ length: mode.first }, (_, rank) => rank + 2));
        expect(seenBelow).toEqual(Array.from({ length: mode.second }, (_, rank) => rank + 2));
        // the largest magnitudes of the range are left to the unbiased branch
        expect(Math.max(...seenAbove, ...seenBelow, 0)).toBeLessThanOrEqual((max - min).toString(2).length - 4);
      }),
    ));

  it('should alternate between both sides of the target as long as they share the same magnitudes', () => {
    // Arrange
    const pointLimits = buildBiasedIntegerPoints(-100, 1000000, 'iid');
    const biasedModes = buildBiasedIntegerModes(-100, 1000000, pointLimits, 'iid');
    const mode = decodeLayout(biasedModes, NumIntegerFamilies).find((mode) => mode.kind === 'magnitude')!;
    const numBuckets = mode.first + mode.second;
    const { instance: mrng, nextInt } = fakeRandom();
    nextInt.mockImplementation((from) => from);

    // Act
    const out: number[] = [];
    for (let bucket = 0; bucket !== numBuckets; ++bucket) {
      out.push(generateBiasedInteger(biasedModes, selectorFor(mode, bucket, numBuckets), mrng));
    }

    // Assert
    expect(out).toEqual([
      2, -2, 4, -4, 8, -8, 16, -16, 32, -32, 64, -64, 128, 256, 512, 1024, 2048, 4096, 8192, 16384, 32768,
    ]);
  });
});

describe('buildBiasedBigIntPoints', () => {
  it('should give selectors to the exact values in range not already produced by a previous one', async () =>
    await fc.assert(
      fc.property(bigIntRangeArb, defaultedBoundsArb, weightingArb, ({ min, max }, defaultedBounds, weighting) => {
        // Arrange
        const values = Array.from({ length: 7 }, (_, index) => biasedBigIntPoint(index, min, max));

        // Act
        const pointLimits = buildBiasedBigIntPoints(min, max, defaultedBounds, weighting);

        // Assert
        expect(pointLimits).toHaveLength(7);
        let lower = 0;
        for (let index = 0; index !== values.length; ++index) {
          const expectSelectors =
            values[index] >= min && values[index] <= max && values.indexOf(values[index]) === index;
          if (!expectSelectors) {
            expect(pointLimits[index]).toBe(lower);
          }
          expect(pointLimits[index]).toBeGreaterThanOrEqual(lower);
          lower = pointLimits[index];
        }
        expect(lower).toBeLessThan(1); // other modes always own selectors
      }),
    ));

  it('should barely give selectors to bounds not chosen by the user and none to their neighbours', async () =>
    await fc.assert(
      fc.property(
        fc.bigInt({ min: -(1n << 64n), max: -10n }),
        fc.bigInt({ min: 10n, max: 1n << 64n }),
        weightingArb,
        (min, max, weighting) => {
          // Arrange / Act
          const chosen = buildBiasedBigIntPoints(min, max, 0, weighting);
          const defaulted = buildBiasedBigIntPoints(min, max, DefaultedMin | DefaultedMax, weighting);

          // Assert
          const share = (limits: number[], index: number) => limits[index] - limits[index - 1];
          expect(share(defaulted, 1)).toBeLessThan(share(chosen, 1)); // min
          expect(share(defaulted, 2)).toBeLessThan(share(chosen, 2)); // max
          expect(share(defaulted, 3)).toBeCloseTo(share(chosen, 3), 12); // target - 1
          expect(share(defaulted, 4)).toBeCloseTo(share(chosen, 4), 12); // target + 1
          expect(share(defaulted, 5)).toBe(0); // min + 1
          expect(share(defaulted, 6)).toBe(0); // max - 1
        },
      ),
    ));
});

describe('buildBiasedBigIntModes', () => {
  it('should split the selectors left by the exact values between the other modes', async () =>
    await fc.assert(
      fc.property(bigIntRangeArb, defaultedBoundsArb, weightingArb, ({ min, max }, defaultedBounds, weighting) => {
        // Arrange
        const pointLimits = buildBiasedBigIntPoints(min, max, defaultedBounds, weighting);

        // Act
        const biasedModes = buildBiasedBigIntModes(min, max, pointLimits, defaultedBounds, weighting);

        // Assert
        const modes = decodeLayout(biasedModes.layout, NumBigIntFamilies);
        expect(modes[0].lower).toBe(pointLimits[6]);
        for (const mode of modes) {
          expect(mode.upper).toBeGreaterThanOrEqual(mode.lower);
        }
        expect(modes[modes.length - 1].upper).toBe(1);
        const nearTarget = modes.find((mode) => mode.kind === 'range')!;
        expect(nearTarget.upper).toBeGreaterThan(nearTarget.lower);
      }),
    ));

  it('should not build ranges close to bounds not chosen by the user', () => {
    // Arrange
    const min = -(1n << 255n);
    const max = (1n << 255n) - 1n;
    const pointLimits = buildBiasedBigIntPoints(min, max, DefaultedMin | DefaultedMax);

    // Act
    const biasedModes = buildBiasedBigIntModes(min, max, pointLimits, DefaultedMin | DefaultedMax);

    // Assert
    const ranges = decodeLayout(biasedModes.layout, NumBigIntFamilies).filter((mode) => mode.kind === 'range');
    expect(ranges[0].upper).toBe(1); // close to the target
    expect(ranges[1].upper).toBe(1); // close to max: no selector
    expect(ranges[2].upper).toBe(1); // close to min: no selector
  });

  it('should be a pure function of the range not altered by generations', async () =>
    await fc.assert(
      fc.property(
        bigIntRangeArb,
        defaultedBoundsArb,
        fc.array(selectorArb),
        ({ min, max }, defaultedBounds, selectors) => {
          // Arrange
          const pointLimits = buildBiasedBigIntPoints(min, max, defaultedBounds);
          const biasedModes = buildBiasedBigIntModes(min, max, pointLimits, defaultedBounds);
          const mrng = new Random(xorshift128plus(42));

          // Act
          for (const selector of selectors) {
            if (biasedPointIndex(pointLimits, selector) === -1) {
              generateBiasedBigInt(biasedModes, selector, mrng);
            }
          }

          // Assert
          expect(pointLimits).toEqual(buildBiasedBigIntPoints(min, max, defaultedBounds));
          expect(biasedModes).toEqual(buildBiasedBigIntModes(min, max, pointLimits, defaultedBounds));
        },
      ),
    ));

  it('should build boundaries around the limits of other numeric types', () => {
    // Arrange
    const min = -(1n << 255n);
    const max = (1n << 255n) - 1n;
    const pointLimits = buildBiasedBigIntPoints(min, max);
    const biasedModes = buildBiasedBigIntModes(min, max, pointLimits);
    const mode = decodeLayout(biasedModes.layout, NumBigIntFamilies)[0];
    const { instance: mrng } = fakeRandom();

    // Act
    const out: bigint[] = [];
    for (let choice = 0; choice !== mode.second; ++choice) {
      out.push(generateBiasedBigInt(biasedModes, selectorFor(mode, choice, mode.second), mrng));
    }

    // Assert
    const positives = out.filter((value) => value > 0n).map(String);
    expect(positives).toEqual([
      '2147483647',
      '2147483648',
      '2147483649',
      '4294967295',
      '4294967296',
      '4294967297',
      '9007199254740990',
      '9007199254740991',
      '9007199254740992',
      '9007199254740993',
      '9223372036854775807',
      '9223372036854775808',
      '9223372036854775809',
      '18446744073709551615',
      '18446744073709551616',
      '18446744073709551617',
    ]);
    expect(out.filter((value) => value < 0n).map((value) => String(-value))).toEqual([...positives].reverse());
  });
});

describe('generateBiasedBigInt', () => {
  it('should only generate bigints of the range, with at most one random draw', async () =>
    await fc.assert(
      fc.property(
        bigIntRangeArb,
        defaultedBoundsArb,
        weightingArb,
        selectorArb,
        fc.integer(),
        ({ min, max }, defaultedBounds, weighting, selector, seed) => {
          // Arrange
          const pointLimits = buildBiasedBigIntPoints(min, max, defaultedBounds, weighting);
          fc.pre(selector >= pointLimits[6]);
          const biasedModes = buildBiasedBigIntModes(min, max, pointLimits, defaultedBounds, weighting);
          const { instance: mrng, nextBigInt } = fakeRandom();
          const source = new Random(xorshift128plus(seed));
          nextBigInt.mockImplementation((from, to) => source.nextBigInt(from, to));

          // Act
          const out = generateBiasedBigInt(biasedModes, selector, mrng);

          // Assert
          expect(typeof out).toBe('bigint');
          expect(out).toBeGreaterThanOrEqual(min);
          expect(out).toBeLessThanOrEqual(max);
          expect(nextBigInt.mock.calls.length).toBeLessThanOrEqual(1);
        },
      ),
    ));

  it('should offer all the magnitudes on both sides of the target to evenly spread selectors', async () =>
    await fc.assert(
      fc.property(bigIntRangeArb, weightingArb, fc.bigInt({ min: 0n }), ({ min, max }, weighting, mod) => {
        // Arrange
        const pointLimits = buildBiasedBigIntPoints(min, max, 0, weighting);
        const biasedModes = buildBiasedBigIntModes(min, max, pointLimits, 0, weighting);
        const mode = decodeLayout(biasedModes.layout, NumBigIntFamilies).find((mode) => mode.kind === 'magnitude')!;
        fc.pre(mode.upper > mode.lower);
        const numBuckets = mode.first + mode.second;
        const target = biasedBigIntPoint(0, min, max);
        const { instance: mrng, nextBigInt } = fakeRandom();
        nextBigInt.mockImplementation((from, to) => from + (mod % (to - from + 1n)));

        // Act
        const out: bigint[] = [];
        for (let bucket = 0; bucket !== numBuckets; ++bucket) {
          out.push(generateBiasedBigInt(biasedModes, selectorFor(mode, bucket, numBuckets), mrng));
        }

        // Assert
        const seenAbove: number[] = [];
        const seenBelow: number[] = [];
        for (let bucket = 0; bucket !== numBuckets; ++bucket) {
          const [smallest, largest] = nextBigInt.mock.calls[bucket];
          expect(smallest.toString(2)).toMatch(/^10*$/);
          expect(largest).toBeGreaterThanOrEqual(smallest);
          expect(largest).toBeLessThan(2n * smallest);
          expect(out[bucket]).toBeGreaterThanOrEqual(min);
          expect(out[bucket]).toBeLessThanOrEqual(max);
          (out[bucket] > target ? seenAbove : seenBelow).push(smallest.toString(2).length);
        }
        expect(seenAbove).toEqual(Array.from({ length: mode.first }, (_, rank) => rank + 2));
        expect(seenBelow).toEqual(Array.from({ length: mode.second }, (_, rank) => rank + 2));
      }),
    ));
});

describe('legacyRangeIndex', () => {
  it('should always select the only range when there is only one', async () =>
    await fc.assert(
      fc.property(selectorArb, (selector) => {
        // Arrange / Act
        const index = legacyRangeIndex(selector, 1);

        // Assert
        expect(index).toBe(0);
      }),
    ));

  it('should select a valid range and the first one for the first two thirds of the selectors', async () =>
    await fc.assert(
      fc.property(selectorArb, fc.integer({ min: 2, max: 3 }), (selector, numRanges) => {
        // Arrange / Act
        const index = legacyRangeIndex(selector, numRanges);

        // Assert
        expect(index).toBeGreaterThanOrEqual(0);
        expect(index).toBeLessThan(numRanges);
        expect(Number.isInteger(index)).toBe(true);
        expect(index === 0).toBe(selector < 2 / 3);
      }),
    ));

  it('should give the same probabilities as the historical draw between -2 * (numRanges - 1) and numRanges - 2', () => {
    for (const numRanges of [2, 3]) {
      // Arrange
      const numSelectors = 3 * (numRanges - 1) * 1000;
      const counts = Array.from({ length: numRanges }, () => 0);

      // Act
      for (let index = 0; index !== numSelectors; ++index) {
        // selectors evenly spread over [0, 1)
        counts[legacyRangeIndex((index + 0.5) / numSelectors, numRanges)] += 1;
      }

      // Assert
      // historical: values -2 * (numRanges - 1) to -1 for the first range, each other value for one of the other ranges
      expect(counts[0]).toBe(2 * (numRanges - 1) * 1000);
      for (let rangeIndex = 1; rangeIndex !== numRanges; ++rangeIndex) {
        expect(counts[rangeIndex]).toBe(1000);
      }
    }
  });
});
