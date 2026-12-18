import type { Arbitrary } from '../../../check/arbitrary/definition/Arbitrary.js';
import type { Random } from '../../../random/generator/Random.js';
import { ModeBiasedArbitrary } from '../ModeBiasedArbitrary.js';
import { timeToDateMapper } from '../mappers/TimeToDate.js';
import type { Mode } from './ModeTable.js';
import { bucketOf, ModeTable } from './ModeTable.js';
import type { ModeWeighting } from './ModeWeighting.js';
import { modeWeighting } from './ModeWeighting.js';

const msPerDay = 86400000;

/**
 * Number of days between 1970-01-01 and the requested day of the proleptic Gregorian calendar, for any year
 * @param year - Any year, including years before year 1
 * @param month - Between 1 (January) and 12 (December)
 * @param day - Day of the month, starting at 1
 */
function daysFromCivilAnyYear(year: number, month: number, day: number): number {
  // Years start on March 1st so that the leap day is the last day of the year
  const shiftedYear = month <= 2 ? year - 1 : year;
  const era = Math.floor(shiftedYear / 400);
  const yearOfEra = shiftedYear - era * 400;
  const dayOfYear = Math.floor((153 * (month > 2 ? month - 3 : month + 9) + 2) / 5) + day - 1;
  const dayOfEra = yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
  return era * 146097 + dayOfEra - 719468;
}

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

/** Number of days between 1970-01-01 and the first day of each year from 1970 to 2100 (included) */
const daysOfContemporaryYears: number[] = [];
for (let year = 1970; year <= 2100; ++year) {
  daysOfContemporaryYears.push(daysFromCivilAnyYear(year, 1, 1));
}
/** Number of days before the first day of each month in a common year */
const daysBeforeMonths = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];

/**
 * Number of days between 1970-01-01 and the requested day of the proleptic Gregorian calendar
 * @param year - Any year, including years before year 1
 * @param month - Between 1 (January) and 12 (December)
 * @param day - Day of the month, starting at 1
 */
export function daysFromCivil(year: number, month: number, day: number): number {
  if (year >= 1970 && year <= 2100) {
    // Fast path for contemporary years
    const leapDay = month > 2 && isLeapYear(year) ? 1 : 0;
    return daysOfContemporaryYears[year - 1970] + daysBeforeMonths[month - 1] + leapDay + day - 1;
  }
  return daysFromCivilAnyYear(year, month, day);
}

/** Day of the week: from 0 (Sunday) to 6 (Saturday) */
function dayOfWeek(days: number): number {
  return (((days + 4) % 7) + 7) % 7; // 1970-01-01 was a Thursday
}

function startOfYear(year: number): number {
  return daysFromCivil(year, 1, 1) * msPerDay;
}

const startOf1970 = 0;
const startOf2000 = startOfYear(2000);
const startOf2040 = startOfYear(2040);
const startOf2100 = startOfYear(2100);
/** Average duration of a year of the Gregorian calendar */
const msPerAverageYear = 365.2425 * msPerDay;
/** First timestamp of each year from 1970 to 2100 (included) */
const startOfContemporaryYears: number[] = daysOfContemporaryYears.map((days) => days * msPerDay);

/**
 * Year of the proleptic Gregorian calendar containing a timestamp, same as `new Date(timestamp).getUTCFullYear()`
 * @param timestamp - Number of milliseconds since 1970-01-01T00:00:00.000Z
 */
export function yearOf(timestamp: number): number {
  if (timestamp >= startOf1970 && timestamp < startOf2100) {
    // Fast path for contemporary timestamps: the estimated year is at most one year away from the real one
    let index = Math.floor(timestamp / msPerAverageYear);
    if (startOfContemporaryYears[index] > timestamp) --index;
    else if (startOfContemporaryYears[index + 1] <= timestamp) ++index;
    return 1970 + index;
  }
  // Years start on March 1st so that the leap day is the last day of the year
  const shiftedDays = Math.floor(timestamp / msPerDay) + 719468;
  const era = Math.floor(shiftedDays / 146097);
  const dayOfEra = shiftedDays - era * 146097;
  const yearOfEra = Math.floor(
    (dayOfEra - Math.floor(dayOfEra / 1460) + Math.floor(dayOfEra / 36524) - Math.floor(dayOfEra / 146096)) / 365,
  );
  const dayOfYear = dayOfEra - (yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100));
  // The last 59 or 60 days of a shifted year are January and February of the next year
  return era * 400 + yearOfEra + (dayOfYear >= 306 ? 1 : 0);
}
const overflowInt32Seconds = 2 ** 31 * 1000;
const overflowUint32Seconds = 2 ** 32 * 1000;
/** Largest distance to the limits of the range for the timestamps close to them: one year */
const nearLimitMaxDistance = 366 * msPerDay;

/**
 * Timestamps (out of the one of the invalid date if any) being accepted by an arbitrary of dates
 */
export interface DateRange {
  /** Smallest timestamp */
  readonly min: number;
  /** Largest timestamp */
  readonly max: number;
  /** Is the invalid date accepted? */
  readonly withInvalidDate: boolean;
  /** First year for the corner cases of the calendar: the range restricted to 1970-2099 if they overlap, the range otherwise */
  minYear(): number;
  /** Last year for the corner cases of the calendar: the range restricted to 1970-2099 if they overlap, the range otherwise */
  maxYear(): number;
  /** Day (number of days since 1970-01-01) of min */
  minDay(): number;
  /** Day (number of days since 1970-01-01) of max */
  maxDay(): number;
}

/**
 * Weights of the modes of dates
 */
type DateModeWeights = {
  /** Each of: invalid date, epoch */
  notable: number;
  /** Each of: min and max of the range */
  bound: number;
  /** Each of: closest timestamps to min and to max */
  nearBound: number;
  /** Timestamps within one year of the limits of the range, distances being uniform on their number of bits */
  nearLimit: number;
  /** Each of the three timestamps around the overflow of 32-bit signed integers storing seconds (2038-01-19) */
  y2038: number;
  /** Each of the major timestamp boundaries */
  boundary: number;
  /** Each of the minor timestamp boundaries */
  minorBoundary: number;
  /** Any day between 1970 (included) and 2100 (excluded) */
  contemporary: number;
  /** Any day between 2000 (included) and 2040 (excluded) */
  recent: number;
  /** February 29th of a leap year */
  leapFeb29: number;
  /** February 28th of a leap year */
  leapFeb28: number;
  /** March 1st of a leap year */
  leapMar1: number;
  /** February 28th of a common year */
  commonFeb28: number;
  /** March 1st of a common year */
  commonMar1: number;
  /** End of February for the years 1900 (common), 2000 (leap) and 2100 (common) */
  century: number;
  /** Last day of a month */
  lastDayOfMonth: number;
  /** First day of a month */
  firstDayOfMonth: number;
  /** December 31st */
  dec31: number;
  /** January 1st */
  jan1: number;
  /** Days of the daylight saving time switches with the rules of Europe and of the United States */
  dstSwitch: number;
  /** Biased values of the underlying arbitrary: closest timestamps to epoch and to the bounds */
  legacy: number;
  /**
   * Weights applied whenever the selected mode has no value fitting in the range.
   * They are relative to each others: they share the weight of the mode without any value.
   */
  fallback: {
    /** Any day of the range */
    anyDay: number;
    /** Each of: first day of a month, last day of a month */
    monthBoundary: number;
    /** Each of: min and max of the range */
    bound: number;
    /** Each of: closest timestamps to min and to max */
    nearBound: number;
    /** Biased values of the underlying arbitrary */
    legacy: number;
  };
};

/**
 * Weights are expressed for 1000 biased values in the default case (no constraint):
 * - iid       : 2 * 72 + 2 * 40 + 2 * 3 + 70 + 3 * 9 + 4 * 6 + 20 * 3 + 130 + 85 + (93 + 10 + 10 + 18 + 10 + 20) + (50 + 36 + 42 + 32) + 20 + 33 = 1000
 * - stratified: 2 * 30 + 2 * 30 + 2 * 5 + 50 + 3 * 12 + 4 * 10 + 20 * 5 + 140 + 110 + (50 + 15 + 15 + 30 + 15 + 35) + (45 + 35 + 40 + 30) + 40 + 44 = 1000
 */
const dateModeWeights: Record<ModeWeighting, DateModeWeights> = {
  iid: {
    notable: 72,
    bound: 40,
    nearBound: 3,
    nearLimit: 70,
    y2038: 9,
    boundary: 6,
    minorBoundary: 3,
    contemporary: 130,
    recent: 85,
    leapFeb29: 93,
    leapFeb28: 10,
    leapMar1: 10,
    commonFeb28: 18,
    commonMar1: 10,
    century: 20,
    lastDayOfMonth: 50,
    firstDayOfMonth: 36,
    dec31: 42,
    jan1: 32,
    dstSwitch: 20,
    legacy: 33,
    fallback: { anyDay: 30, monthBoundary: 15, bound: 12.5, nearBound: 2.5, legacy: 10 },
  },
  stratified: {
    notable: 30,
    bound: 30,
    nearBound: 5,
    nearLimit: 50,
    y2038: 12,
    boundary: 10,
    minorBoundary: 5,
    contemporary: 140,
    recent: 110,
    leapFeb29: 50,
    leapFeb28: 15,
    leapMar1: 15,
    commonFeb28: 30,
    commonMar1: 15,
    century: 35,
    lastDayOfMonth: 45,
    firstDayOfMonth: 35,
    dec31: 40,
    jan1: 30,
    dstSwitch: 40,
    legacy: 44,
    fallback: { anyDay: 30, monthBoundary: 15, bound: 12.5, nearBound: 2.5, legacy: 10 },
  },
};

type SpecialWeightName = 'notable' | 'y2038' | 'boundary' | 'minorBoundary';

/**
 * Special timestamps, with the name of the weight to be applied to them
 */
const specialTimestamps: [number, SpecialWeightName][] = [
  // Invalid date and epoch
  [Number.NaN, 'notable'],
  [0, 'notable'],
  // One millisecond and one day around epoch
  [-1, 'minorBoundary'],
  [1, 'minorBoundary'],
  [-msPerDay, 'minorBoundary'],
  [msPerDay, 'minorBoundary'],
  // Overflow of 32-bit signed integers storing seconds: 2038-01-19T03:14:08.000Z
  [overflowInt32Seconds - 1000, 'boundary'],
  [overflowInt32Seconds - 1, 'y2038'],
  [overflowInt32Seconds, 'y2038'],
  [overflowInt32Seconds + 1, 'y2038'],
  // Underflow of 32-bit signed integers storing seconds: 1901-12-13T20:45:52.000Z
  [-overflowInt32Seconds - 1, 'minorBoundary'],
  [-overflowInt32Seconds, 'minorBoundary'],
  [-overflowInt32Seconds + 1, 'minorBoundary'],
  // Overflow of 32-bit unsigned integers storing seconds: 2106-02-07T06:28:16.000Z
  [overflowUint32Seconds - 1, 'minorBoundary'],
  [overflowUint32Seconds, 'boundary'],
  // One more digit for timestamps in milliseconds: 2001-09-09T01:46:40.000Z and 2286-11-20T17:46:40.000Z
  [1e12 - 1, 'minorBoundary'],
  [1e12, 'boundary'],
  [1e13 - 1, 'minorBoundary'],
  [1e13, 'boundary'],
  // Years changing the way dates are formatted or parsed: negative years, 2-digit years, years before 1900, 5-digit years
  [startOfYear(0) - 1, 'minorBoundary'],
  [startOfYear(0), 'minorBoundary'],
  [startOfYear(1) - 1, 'minorBoundary'],
  [startOfYear(1), 'minorBoundary'],
  [startOfYear(100) - 1, 'minorBoundary'],
  [startOfYear(100), 'minorBoundary'],
  [startOfYear(1900) - 1, 'minorBoundary'],
  [startOfYear(1900), 'minorBoundary'],
  [startOfYear(10000) - 1, 'minorBoundary'],
  [startOfYear(10000), 'minorBoundary'],
];

/** End of February for the years divisible by 100 next to our days: only 2000 is a leap year */
const centuryDays: number[] = [
  daysFromCivil(1900, 2, 28),
  daysFromCivil(1900, 3, 1),
  daysFromCivil(2000, 2, 28),
  daysFromCivil(2000, 2, 29),
  daysFromCivil(2000, 3, 1),
  daysFromCivil(2100, 2, 28),
  daysFromCivil(2100, 3, 1),
];

/**
 * Shares of the most notable times of the day, any other time of the day gets the remaining share
 */
type TimeShares = {
  /** Share of 00:00:00.000 */
  startOfDay: number;
  /** Share of 23:59:59.999 */
  endOfDay: number;
  /** Share of 12:00:00.000 */
  middleOfDay: number;
};

/** Times of the day for the corner cases of the calendar */
const calendarTimeShares: TimeShares = { startOfDay: 0.3, endOfDay: 0.25, middleOfDay: 0.15 };
/** Times of the day when the day can be any day */
const anyDayTimeShares: TimeShares = { startOfDay: 0.15, endOfDay: 0.1, middleOfDay: 0.05 };

/**
 * Check whether or not a timestamp (NaN for the invalid date) is accepted by the range
 */
function isAccepted(timestamp: number, range: DateRange): boolean {
  return timestamp !== timestamp ? range.withInvalidDate : timestamp >= range.min && timestamp <= range.max;
}

/**
 * Timestamp for a day (number of days since 1970-01-01), the time of the day being derived from position:
 * very beginning of the day, very end of the day, noon or any time
 */
function toTimestamp(
  day: number,
  timeShares: TimeShares,
  mrng: Random,
  position: number,
  range: DateRange,
): number | undefined {
  let timestamp = day * msPerDay;
  if (position >= timeShares.startOfDay + timeShares.endOfDay + timeShares.middleOfDay) {
    timestamp += mrng.nextInt(0, msPerDay - 1);
  } else if (position >= timeShares.startOfDay + timeShares.endOfDay) {
    timestamp += msPerDay / 2;
  } else if (position >= timeShares.startOfDay) {
    timestamp += msPerDay - 1;
  }
  return timestamp >= range.min && timestamp <= range.max ? timestamp : undefined;
}

/**
 * Timestamp for any day of the range standing between startDay (included) and endDay (excluded)
 */
function nextAnyDay(
  startDay: number,
  endDay: number,
  mrng: Random,
  position: number,
  range: DateRange,
): number | undefined {
  const minDay = Math.max(range.minDay(), startDay);
  const numDays = Math.min(range.maxDay(), endDay - 1) - minDay + 1;
  if (!(numDays >= 1)) {
    return undefined;
  }
  const bucket = bucketOf(position, numDays);
  return toTimestamp(minDay + bucket, anyDayTimeShares, mrng, position * numDays - bucket, range);
}

/**
 * Timestamp for a given day of a leap year, if any close to the selected year
 */
function nextDayOfLeapYear(
  month: number,
  day: number,
  mrng: Random,
  position: number,
  range: DateRange,
): number | undefined {
  const minYear = range.minYear();
  const maxYear = range.maxYear();
  const numYears = maxYear - minYear + 1;
  const bucket = bucketOf(position, numYears);
  const year = minYear + bucket;
  let leapYear = year - (((year % 4) + 4) % 4);
  if (leapYear < minYear || !isLeapYear(leapYear)) {
    if (leapYear + 4 <= maxYear && isLeapYear(leapYear + 4)) leapYear += 4;
    else if (leapYear - 4 >= minYear && isLeapYear(leapYear - 4)) leapYear -= 4;
    else return undefined;
  }
  const days = daysFromCivil(leapYear, month, day);
  return toTimestamp(days, calendarTimeShares, mrng, position * numYears - bucket, range);
}

/**
 * Timestamp for a given day of a common year (not leap), if any close to the selected year
 */
function nextDayOfCommonYear(
  month: number,
  day: number,
  mrng: Random,
  position: number,
  range: DateRange,
): number | undefined {
  const minYear = range.minYear();
  const maxYear = range.maxYear();
  const numYears = maxYear - minYear + 1;
  const bucket = bucketOf(position, numYears);
  let commonYear = minYear + bucket;
  if (isLeapYear(commonYear)) {
    if (commonYear + 1 <= maxYear) ++commonYear;
    else if (commonYear - 1 >= minYear) --commonYear;
    else return undefined;
  }
  const days = daysFromCivil(commonYear, month, day);
  return toTimestamp(days, calendarTimeShares, mrng, position * numYears - bucket, range);
}

/**
 * Timestamp for a given day of any year
 */
function nextDayOfYear(
  month: number,
  day: number,
  mrng: Random,
  position: number,
  range: DateRange,
): number | undefined {
  const minYear = range.minYear();
  const numYears = range.maxYear() - minYear + 1;
  const bucket = bucketOf(position, numYears);
  const days = daysFromCivil(minYear + bucket, month, day);
  return toTimestamp(days, calendarTimeShares, mrng, position * numYears - bucket, range);
}

/**
 * Timestamp for the first day of a month, or for the day before (last day of a month) when offset is -1
 */
function nextMonthBoundary(offset: number, mrng: Random, position: number, range: DateRange): number | undefined {
  const minYear = range.minYear();
  const numMonths = (range.maxYear() - minYear + 1) * 12;
  const bucket = bucketOf(position, numMonths);
  // When looking for the last day of a month, months are shifted by one so that the last day of maxYear can be reached
  const month = bucket - offset;
  const days = daysFromCivil(minYear + Math.floor(month / 12), (month % 12) + 1, 1) + offset;
  return toTimestamp(days, calendarTimeShares, mrng, position * numMonths - bucket, range);
}

/** Number of rules for daylight saving time switches */
const numDstRules = 4;

/**
 * Timestamp for a day having a daylight saving time switch:
 * - last Sunday of March (rule 0) or of October (rule 1): rules of Europe,
 * - second Sunday of March (rule 2) or first Sunday of November (rule 3): rules of the United States.
 */
function nextDstSwitch(mrng: Random, position: number, range: DateRange): number | undefined {
  const minYear = range.minYear();
  const numVariants = (range.maxYear() - minYear + 1) * numDstRules;
  const bucket = bucketOf(position, numVariants);
  const year = minYear + Math.floor(bucket / numDstRules);
  const rule = bucket % numDstRules;
  let days: number;
  if (rule < 2) {
    const lastDay = daysFromCivil(year, rule === 0 ? 4 : 11, 1) - 1;
    days = lastDay - dayOfWeek(lastDay);
  } else {
    const firstDay = daysFromCivil(year, rule === 2 ? 3 : 11, 1);
    const firstSunday = firstDay + ((7 - dayOfWeek(firstDay)) % 7);
    days = rule === 2 ? firstSunday + 7 : firstSunday;
  }
  return toTimestamp(days, calendarTimeShares, mrng, position * numVariants - bucket, range);
}

/** Number of bits of the largest distance to the limits of the range */
const nearLimitMaxBits = Math.floor(Math.log2(nearLimitMaxDistance)) + 1;
const powersOf2: number[] = [];
for (let exponent = 0; exponent <= nearLimitMaxBits; ++exponent) {
  powersOf2.push(2 ** exponent);
}

/**
 * Timestamp close to one of the limits of the range: from 1 millisecond to 1 year away from min or from max.
 * The side and the number of bits of the distance come from the position, the distance itself is uniform.
 */
function nextNearLimit(mrng: Random, position: number, range: DateRange): number | undefined {
  const maxDistance = Math.min(range.max - range.min, nearLimitMaxDistance);
  if (!(maxDistance >= 1)) {
    return undefined;
  }
  const fromMax = position >= 0.5;
  const subPosition = fromMax ? position * 2 - 1 : position * 2;
  // Distances having the same number of bits: from 2**(bits-1) to 2**bits - 1
  const numBits = maxDistance === nearLimitMaxDistance ? nearLimitMaxBits : Math.floor(Math.log2(maxDistance)) + 1;
  const bits = 1 + bucketOf(subPosition, numBits);
  const smallest = powersOf2[bits - 1];
  const numDistances = Math.min(powersOf2[bits] - 1, maxDistance) - smallest + 1;
  // Uniform distance: 52 random bits are more than enough for distances below 2**36 (and much faster than nextInt for them)
  const uniform = (mrng.nextInt(0, 0x3ffffff) * 0x4000000 + mrng.nextInt(0, 0x3ffffff)) / 0x10000000000000;
  const distance = smallest + Math.floor(uniform * numDistances);
  return fromMax ? range.max - distance : range.min + distance;
}

function buildModes(): ModeTable<DateRange> {
  const weights = dateModeWeights[modeWeighting];

  // Special timestamps
  const modes: Mode<DateRange>[] = [];
  for (const [timestamp, weightName] of specialTimestamps) {
    modes.push({ weight: weights[weightName], value: timestamp });
  }

  // Bounds of the range: skipped when they already are special timestamps of same or higher weight
  const specialsAtLeast = (weight: number): number[] =>
    specialTimestamps.filter(([, weightName]) => weights[weightName] >= weight).map(([timestamp]) => timestamp);
  const boundSpecials = specialsAtLeast(weights.bound);
  const nearBoundSpecials = specialsAtLeast(weights.nearBound);
  const afterMinIfNotSpecial = (range: DateRange): number | undefined =>
    range.min < range.max && !nearBoundSpecials.includes(range.min + 1) ? range.min + 1 : undefined;
  const beforeMaxIfNotSpecial = (range: DateRange): number | undefined =>
    range.min < range.max && !nearBoundSpecials.includes(range.max - 1) ? range.max - 1 : undefined;
  modes.push(
    {
      weight: weights.bound,
      generate: (_mrng, _position, range) => (boundSpecials.includes(range.min) ? undefined : range.min),
    },
    {
      weight: weights.bound,
      generate: (_mrng, _position, range) => (boundSpecials.includes(range.max) ? undefined : range.max),
    },
    { weight: weights.nearBound, generate: (_mrng, _position, range) => afterMinIfNotSpecial(range) },
    { weight: weights.nearBound, generate: (_mrng, _position, range) => beforeMaxIfNotSpecial(range) },
    { weight: weights.nearLimit, generate: nextNearLimit },
  );

  // Windows of time
  modes.push(
    {
      weight: weights.contemporary,
      generate: (mrng, position, range) =>
        nextAnyDay(startOf1970 / msPerDay, startOf2100 / msPerDay, mrng, position, range),
    },
    {
      weight: weights.recent,
      generate: (mrng, position, range) =>
        nextAnyDay(startOf2000 / msPerDay, startOf2040 / msPerDay, mrng, position, range),
    },
  );

  // Corner cases of the calendar
  modes.push(
    { weight: weights.leapFeb29, generate: (mrng, position, range) => nextDayOfLeapYear(2, 29, mrng, position, range) },
    { weight: weights.leapFeb28, generate: (mrng, position, range) => nextDayOfLeapYear(2, 28, mrng, position, range) },
    { weight: weights.leapMar1, generate: (mrng, position, range) => nextDayOfLeapYear(3, 1, mrng, position, range) },
    {
      weight: weights.commonFeb28,
      generate: (mrng, position, range) => nextDayOfCommonYear(2, 28, mrng, position, range),
    },
    {
      weight: weights.commonMar1,
      generate: (mrng, position, range) => nextDayOfCommonYear(3, 1, mrng, position, range),
    },
    {
      weight: weights.century,
      generate: (mrng, position, range) => {
        const bucket = bucketOf(position, centuryDays.length);
        const timePosition = position * centuryDays.length - bucket;
        return toTimestamp(centuryDays[bucket], calendarTimeShares, mrng, timePosition, range);
      },
    },
    {
      weight: weights.lastDayOfMonth,
      generate: (mrng, position, range) => nextMonthBoundary(-1, mrng, position, range),
    },
    {
      weight: weights.firstDayOfMonth,
      generate: (mrng, position, range) => nextMonthBoundary(0, mrng, position, range),
    },
    { weight: weights.dec31, generate: (mrng, position, range) => nextDayOfYear(12, 31, mrng, position, range) },
    { weight: weights.jan1, generate: (mrng, position, range) => nextDayOfYear(1, 1, mrng, position, range) },
    { weight: weights.dstSwitch, generate: nextDstSwitch },
  );

  // Modes to be used whenever the selected mode has no value fitting in the range
  const fallbackModes: Mode<DateRange>[] = [
    {
      weight: weights.fallback.anyDay,
      generate: (mrng, position, range) => nextAnyDay(range.minDay(), range.maxDay() + 1, mrng, position, range),
    },
    {
      weight: weights.fallback.monthBoundary,
      generate: (mrng, position, range) => nextMonthBoundary(0, mrng, position, range),
    },
    {
      weight: weights.fallback.monthBoundary,
      generate: (mrng, position, range) => nextMonthBoundary(-1, mrng, position, range),
    },
    { weight: weights.fallback.bound, generate: (_mrng, _position, range) => range.min },
    { weight: weights.fallback.bound, generate: (_mrng, _position, range) => range.max },
    { weight: weights.fallback.nearBound, generate: (_mrng, _position, range) => afterMinIfNotSpecial(range) },
    { weight: weights.fallback.nearBound, generate: (_mrng, _position, range) => beforeMaxIfNotSpecial(range) },
  ];
  const fallbackTable = new ModeTable(fallbackModes, weights.fallback.legacy, isAccepted, undefined);

  return new ModeTable(modes, weights.legacy, isAccepted, fallbackTable);
}

let dateModesTable: ModeTable<DateRange> | undefined = undefined;

/**
 * Table of modes producing the biased values of dates.
 * It produces timestamps in milliseconds, NaN standing for the invalid date.
 *
 * Biased values are taken from one of the following modes:
 * - special timestamps: invalid date, epoch, overflows of 32-bit integers storing seconds, extra digit in timestamps, extra or missing digit in years...
 * - bounds of the range: min, max, their closest neighbours and timestamps less than one year away from them,
 * - windows of time: any day for contemporary dates (1970-2100) and for recent ones (2000-2040),
 * - corner cases of the calendar: end of February for leap years and common years, first and last days of months and years, daylight saving time switches...
 * - legacy: biased values of the underlying arbitrary.
 * Days come with a time being the very beginning of the day, its very end, noon or any time.
 *
 * Whenever the selected mode has no value fitting in the range, the value is derived from the range itself:
 * one of its bounds or their closest neighbours, the first or the last day of one of its months or any of its days.
 */
function dateModes(): ModeTable<DateRange> {
  if (dateModesTable === undefined) {
    dateModesTable = buildModes();
  }
  return dateModesTable;
}

/**
 * Arbitrary of dates built on top of an arbitrary of timestamps (the source arbitrary),
 * taking its biased values from the modes of dates.
 *
 * Created for each call to the builder of the arbitrary: the years of the calendar are computed on demand.
 */
export class DateModeArbitrary extends ModeBiasedArbitrary<Date> implements DateRange {
  private readonly modes: ModeTable<DateRange>;
  private minYearValue: number = Number.NaN;
  private maxYearValue: number = Number.NaN;
  private minDayValue: number = Number.NaN;
  private maxDayValue: number = Number.NaN;

  /**
   * @param sourceBuilder - Build the source arbitrary: the arbitrary of timestamps mapped to the same dates, out of any bias
   * @param min - Smallest timestamp
   * @param max - Largest timestamp
   * @param withInvalidDate - Is the invalid date accepted?
   */
  constructor(
    private readonly sourceBuilder: (arb: DateModeArbitrary) => Arbitrary<Date>,
    readonly min: number,
    readonly max: number,
    readonly withInvalidDate: boolean,
  ) {
    super();
    this.modes = dateModes();
  }

  protected buildSource(): Arbitrary<Date> {
    return this.sourceBuilder(this);
  }

  protected nextBiased(mrng: Random, position: number): number | undefined {
    return this.modes.next(mrng, position, this);
  }

  protected fromBiased(biasedNumber: number): Date {
    return timeToDateMapper(biasedNumber);
  }

  minYear(): number {
    if (this.minYearValue !== this.minYearValue) {
      this.computeCalendar();
    }
    return this.minYearValue;
  }

  maxYear(): number {
    if (this.maxYearValue !== this.maxYearValue) {
      this.computeCalendar();
    }
    return this.maxYearValue;
  }

  minDay(): number {
    if (this.minDayValue !== this.minDayValue) {
      this.computeCalendar();
    }
    return this.minDayValue;
  }

  maxDay(): number {
    if (this.maxDayValue !== this.maxDayValue) {
      this.computeCalendar();
    }
    return this.maxDayValue;
  }

  private computeCalendar(): void {
    const overlapMin = Math.max(this.min, startOf1970);
    const overlapMax = Math.min(this.max, startOf2100 - 1);
    const overlaps = overlapMin <= overlapMax;
    this.minYearValue = yearOf(overlaps ? overlapMin : this.min);
    this.maxYearValue = yearOf(overlaps ? overlapMax : this.max);
    this.minDayValue = Math.floor(this.min / msPerDay);
    this.maxDayValue = Math.floor(this.max / msPerDay);
  }
}
