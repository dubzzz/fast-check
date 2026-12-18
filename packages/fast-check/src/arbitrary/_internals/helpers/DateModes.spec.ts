import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { xorshift128plus } from 'pure-rand/generator/xorshift128plus';
import { Random } from '../../../random/generator/Random.js';
import type { DateConstraints } from '../../date.js';
import { date } from '../../date.js';
import { daysFromCivil, yearOf } from './DateModes.js';

/** With a bias factor of 1, arbitraries always take their biased branch */
const alwaysBiased = 1;
const msPerDay = 86400000;
const minTime = -8640000000000000;
const maxTime = 8640000000000000;

/** Timestamps produced by numValues calls to generate with a bias factor of 1 (NaN for invalid dates) */
function biasedTimestamps(ct: DateConstraints, numValues: number): number[] {
  const arb = date(ct);
  const mrng = new Random(xorshift128plus(42));
  const timestamps: number[] = [];
  for (let index = 0; index !== numValues; ++index) {
    timestamps.push(arb.generate(mrng, alwaysBiased).value.getTime());
  }
  return timestamps;
}

function constraintsArb(): fc.Arbitrary<DateConstraints> {
  const timeArb = fc.oneof(
    fc.integer({ min: minTime, max: maxTime }),
    fc.integer({ min: -2208988800000, max: 4102444800000 }), // 1900 to 2100
    fc.constantFrom(0, -1, 1, 2 ** 31 * 1000, 951782400000, minTime, maxTime),
  );
  return fc
    .tuple(timeArb, timeArb, fc.boolean(), fc.boolean(), fc.option(fc.boolean(), { nil: undefined }))
    .map(([t1, t2, withMin, withMax, noInvalidDate]) => ({
      min: withMin ? new Date(Math.min(t1, t2)) : undefined,
      max: withMax ? new Date(Math.max(t1, t2)) : undefined,
      noInvalidDate,
    }));
}

describe('daysFromCivil', () => {
  it('should compute the number of days since 1970-01-01 of any day of the proleptic Gregorian calendar', async () =>
    await fc.assert(
      fc.property(
        fc.integer({ min: -271820, max: 275759 }),
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 1, max: 31 }),
        (year, month, day) => {
          // Arrange
          const expected = new Date(0);
          expected.setUTCFullYear(year, month - 1, day); // contrary to Date.UTC, years 0 to 99 are not shifted

          // Act
          const days = daysFromCivil(year, month, day);

          // Assert
          expect(days * msPerDay).toBe(expected.getTime());
        },
      ),
    ));
});

describe('yearOf', () => {
  it('should compute the same year as Date for any timestamp of the Date range', async () =>
    await fc.assert(
      fc.property(
        fc.oneof(
          fc.integer({ min: minTime, max: maxTime }),
          fc.integer({ min: -2208988800000, max: 4102444800000 }), // 1900 to 2100
          fc.integer({ min: -100, max: 100 }).map((year) => Date.UTC(2000 + year, 0, 1)), // starts of years
          fc.integer({ min: -100, max: 100 }).map((year) => Date.UTC(2000 + year, 0, 1) - 1), // ends of years
        ),
        (timestamp) => {
          // Arrange
          const expected = new Date(timestamp).getUTCFullYear();

          // Act
          const year = yearOf(timestamp);

          // Assert
          expect(year).toBe(expected);
        },
      ),
    ));
});

describe('dateBiasedValueGenerator', () => {
  it('should only produce dates matching the constraints', async () =>
    await fc.assert(
      fc.property(constraintsArb(), fc.noShrink(fc.integer()), (ct, seed) => {
        // Arrange
        const arb = date(ct);
        const mrng = new Random(xorshift128plus(seed));

        // Act / Assert
        for (let index = 0; index !== 50; ++index) {
          const g = arb.generate(mrng, alwaysBiased);
          const time = g.value.getTime();
          if (Number.isNaN(time)) {
            expect(ct.noInvalidDate).not.toBe(true);
          } else {
            expect(time).toBeGreaterThanOrEqual(ct.min !== undefined ? ct.min.getTime() : minTime);
            expect(time).toBeLessThanOrEqual(ct.max !== undefined ? ct.max.getTime() : maxTime);
          }
          expect(arb.canShrinkWithoutContext(g.value)).toBe(true);
        }
      }),
    ));

  it('should produce the special timestamps', () => {
    // Arrange / Act
    const timestamps = biasedTimestamps({}, 20000);

    // Assert
    const y2038 = 2 ** 31 * 1000;
    for (const t of [0, -1, 1, y2038 - 1, y2038, y2038 + 1, -y2038, 2 ** 32 * 1000, 1e12, 1e13, minTime, maxTime]) {
      expect(timestamps, `missing ${t}`).toContain(t);
    }
    expect(timestamps.some((t) => Number.isNaN(t))).toBe(true);
    for (const year of [0, 1, 100, 1900, 10000]) {
      const startOfYear = new Date(0);
      startOfYear.setUTCFullYear(year, 0, 1);
      expect(timestamps, `missing start of year ${year}`).toContain(startOfYear.getTime());
      expect(timestamps, `missing end of year ${year - 1}`).toContain(startOfYear.getTime() - 1);
    }
  });

  it('should produce the corner cases of the calendar', () => {
    // Arrange / Act
    const dates = biasedTimestamps({ noInvalidDate: true }, 20000).map((t) => new Date(t));

    // Assert
    const isLeapYear = (y: number) => y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
    const is = (month: number, day: number) => (d: Date) => d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
    const inContemporaryWindow = (d: Date) => d.getUTCFullYear() >= 1970 && d.getUTCFullYear() < 2100;
    const isLastDayOfMonth = (d: Date) => new Date(d.getTime() + msPerDay).getUTCDate() === 1;
    const timeOfDay = (d: Date) => ((d.getTime() % msPerDay) + msPerDay) % msPerDay;
    expect(dates.filter((d) => inContemporaryWindow(d) && d.getTime() > msPerDay).length).toBeGreaterThan(10000);
    expect(dates.filter(is(2, 29)).length).toBeGreaterThan(500);
    expect(dates.filter((d) => is(2, 28)(d) && !isLeapYear(d.getUTCFullYear())).length).toBeGreaterThan(50);
    expect(dates.filter((d) => is(3, 1)(d) && isLeapYear(d.getUTCFullYear())).length).toBeGreaterThan(50);
    expect(dates.filter((d) => [1900, 2000, 2100].includes(d.getUTCFullYear()) && is(2, 28)(d)).length).toBeGreaterThan(
      10,
    );
    expect(dates.filter((d) => isLastDayOfMonth(d) && timeOfDay(d) === msPerDay - 1).length).toBeGreaterThan(500);
    expect(dates.filter((d) => is(12, 31)(d) && d.getTime() > 0).length).toBeGreaterThan(300);
    expect(dates.filter((d) => is(1, 1)(d) && d.getTime() > msPerDay).length).toBeGreaterThan(300);
    expect(dates.filter((d) => timeOfDay(d) === 0 && d.getTime() !== 0).length).toBeGreaterThan(1000);
    expect(dates.filter((d) => timeOfDay(d) === msPerDay / 2).length).toBeGreaterThan(300);
  });

  it('should produce timestamps close to the limits of the range', () => {
    // Arrange / Act
    const timestamps = biasedTimestamps({ noInvalidDate: true }, 20000);

    // Assert
    const msPerYear = 366 * msPerDay;
    const nearMin = timestamps.filter((t) => t > minTime + 1 && t <= minTime + msPerYear);
    const nearMax = timestamps.filter((t) => t < maxTime - 1 && t >= maxTime - msPerYear);
    expect(nearMin.length).toBeGreaterThan(300);
    expect(nearMax.length).toBeGreaterThan(300);
    expect(nearMax.filter((t) => maxTime - t < 1000).length).toBeGreaterThan(50); // less than one second away
    expect(nearMax.filter((t) => maxTime - t > msPerDay).length).toBeGreaterThan(50); // more than one day away
  });

  it('should produce the bounds, their closest timestamps and days of the range when no special timestamp fits', () => {
    // Arrange
    const min = Date.UTC(2003, 4, 5, 6, 7, 8, 9);
    const max = Date.UTC(2003, 6, 5, 6, 7, 8, 9);

    // Act
    const timestamps = biasedTimestamps({ min: new Date(min), max: new Date(max), noInvalidDate: true }, 5000);

    // Assert
    expect(timestamps).toContain(min);
    expect(timestamps).toContain(max);
    expect(timestamps).toContain(min + 1);
    expect(timestamps).toContain(max - 1);
    expect(timestamps).toContain(Date.UTC(2003, 5, 1)); // first day of a month at midnight
    expect(timestamps).toContain(Date.UTC(2003, 5, 30, 23, 59, 59, 999)); // last day of a month, end of day
    expect(timestamps.every((t) => t >= min && t <= max)).toBe(true);
  });
});
