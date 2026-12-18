import type { Arbitrary } from '../../../check/arbitrary/definition/Arbitrary.js';
import type { Random } from '../../../random/generator/Random.js';
import { ModeBiasedArbitrary } from '../ModeBiasedArbitrary.js';
import { EPSILON_32, MAX_VALUE_32, MIN_VALUE_32 } from './FloatHelpers.js';
import type { Mode, ModeGenerator } from './ModeTable.js';
import { bucketOf, ModeTable } from './ModeTable.js';
import type { ModeWeighting } from './ModeWeighting.js';
import { modeWeighting } from './ModeWeighting.js';

/**
 * Characteristics of a floating point format
 */
export type FloatingPointFormat = {
  /** Round a number to the closest value of the format */
  round: (value: number) => number;
  /** Largest finite value */
  maxValue: number;
  /** Smallest strictly positive value */
  minValue: number;
  /** Smallest strictly positive normal value */
  minNormalValue: number;
  /** Smallest value having the same exponent as the largest finite value */
  maxExponentValue: number;
  /** Difference between 1 and the smallest value greater than 1 */
  epsilon: number;
  /** Any integer up to 2 ** integerBits can be represented by the format */
  integerBits: number;
  /** Number of bits of the significand of subnormal values: they are the multiples of minValue up to 2 ** subnormalBits excluded */
  subnormalBits: number;
};

function identity(value: number): number {
  return value;
}

/** 64-bit floating point numbers */
export const doubleFormat: FloatingPointFormat = {
  round: identity,
  maxValue: Number.MAX_VALUE,
  minValue: Number.MIN_VALUE,
  minNormalValue: 2 ** -1022,
  maxExponentValue: 2 ** 1023,
  epsilon: Number.EPSILON,
  integerBits: 53,
  subnormalBits: 52,
};

/** 32-bit floating point numbers */
export const floatFormat: FloatingPointFormat = {
  round: Math.fround,
  maxValue: MAX_VALUE_32,
  minValue: MIN_VALUE_32,
  minNormalValue: 2 ** -126,
  maxExponentValue: 2 ** 127,
  epsilon: EPSILON_32,
  integerBits: 24,
  subnormalBits: 23,
};

/**
 * Values (out of NaN if any) being accepted by an arbitrary of floating point numbers
 */
export interface FloatingPointRange {
  /** Smallest value, -0 being considered as smaller than +0 */
  readonly min: number;
  /** Largest value, +0 being considered as larger than -0 */
  readonly max: number;
  /** Is NaN accepted? */
  readonly withNaN: boolean;
  /** When true, integer values are excluded from the range */
  readonly noInteger: boolean;
  /** Closest value to min among the values of the range being greater than it, min if there is none */
  afterMin(): number;
  /** Closest value to max among the values of the range being smaller than it, max if there is none */
  beforeMax(): number;
}

/**
 * Weights of the modes of floating point numbers
 */
type FloatingPointModeWeights = {
  /** Each of: NaN, +0, -0, 1, -1, min and max of the range (-infinity and +infinity by default) */
  notable: number;
  /** Each of: closest values to min and to max (-maxValue and +maxValue by default), smallest strictly positive value */
  edge: number;
  /** Values having the same exponent as the largest finite value: summing two of them with the same sign overflows */
  huge: number;
  /** Subnormal values: smaller than the smallest normal value, their inverse overflows */
  tiny: number;
  /** Each of: 0.5, -0.5, 0.1, largest safe integer */
  special: number;
  /** Each of the other special values */
  minorSpecial: number;
  /** Integers of small magnitude: 1 to 100 in absolute value */
  smallInteger: number;
  /** Integers of any magnitude: uniform on the number of digits in base 2 and 10 */
  integer: number;
  /** Decimal numbers: n / 10^k with k in 1 to 3 */
  decimal: number;
  /** Numbers at human scale: magnitude between 2**-10 and 2**21, uniform on the exponent */
  humanScale: number;
  /** Biased values of the underlying arbitrary: closest values to zero and to the bounds */
  legacy: number;
  /**
   * Weights applied whenever the selected mode has no value fitting in the range.
   * They are relative to each others: they share the weight of the mode without any value.
   */
  fallback: {
    /** Number uniformly spread over the range when both bounds have been tightened, number at human scale otherwise */
    continuous: number;
    /** Value at the middle of the range when both bounds have been tightened, same as continuous otherwise */
    midpoint: number;
    /** Each of: min and max of the range */
    bound: number;
    /** Each of: closest values to min and to max */
    edge: number;
    /** Biased values of the underlying arbitrary */
    legacy: number;
  };
};

/**
 * Weights are expressed for 1000 biased values in the default case (no constraint):
 * - iid       : 7 * 72 + 3 * 29 + 95 + 30 + 4 * 8 + 20 * 2 + 30 + 34 + 95 + 45 + 8 = 1000
 * - stratified: 7 * 30 + 3 * 30 + 60 + 30 + 4 * 20 + 20 * 6 + 55 + 65 + 160 + 110 + 20 = 1000
 */
const floatingPointModeWeights: Record<ModeWeighting, FloatingPointModeWeights> = {
  iid: {
    notable: 72,
    edge: 29,
    huge: 95,
    tiny: 30,
    special: 8,
    minorSpecial: 2,
    smallInteger: 30,
    integer: 34,
    decimal: 95,
    humanScale: 45,
    legacy: 8,
    fallback: { continuous: 45, midpoint: 12, bound: 9, edge: 6.5, legacy: 12 },
  },
  stratified: {
    notable: 30,
    edge: 30,
    huge: 60,
    tiny: 30,
    special: 20,
    minorSpecial: 6,
    smallInteger: 55,
    integer: 65,
    decimal: 160,
    humanScale: 110,
    legacy: 20,
    fallback: { continuous: 45, midpoint: 12, bound: 9, edge: 6.5, legacy: 12 },
  },
};

type SpecialWeightName = 'notable' | 'edge' | 'special' | 'minorSpecial';

/**
 * Special values of a floating point format, with the name of the weight to be applied to them.
 * Infinities and largest finite values are not part of them: they come from the bounds of the range.
 */
function specialValuesFor(format: FloatingPointFormat): [number, SpecialWeightName][] {
  const round = format.round;
  const maxSafeInteger = 2 ** format.integerBits - 1;
  return [
    // Values breaking usual properties of numbers, neutral elements
    [Number.NaN, 'notable'],
    [0, 'notable'],
    [-0, 'notable'],
    [1, 'notable'],
    [-1, 'notable'],
    // Underflows
    [format.minValue, 'edge'],
    [-format.minValue, 'minorSpecial'],
    [format.minNormalValue, 'minorSpecial'],
    // Rounding: ties, decimal numbers without any exact representation
    [0.5, 'special'],
    [-0.5, 'special'],
    [round(0.1), 'special'],
    [round(0.2), 'minorSpecial'],
    [round(0.3), 'minorSpecial'],
    [round(1 / 3), 'minorSpecial'],
    // Bases
    [2, 'minorSpecial'],
    [10, 'minorSpecial'],
    [100, 'minorSpecial'],
    // Precision around 1
    [format.epsilon, 'minorSpecial'],
    [1 + format.epsilon, 'minorSpecial'],
    [1 - format.epsilon / 2, 'minorSpecial'],
    // Integers: limits of the integers without any hole
    [maxSafeInteger, 'special'],
    [-maxSafeInteger, 'minorSpecial'],
    [maxSafeInteger + 1, 'minorSpecial'],
    [maxSafeInteger + 3, 'minorSpecial'],
    // Integers: limits of the 32-bit integers
    [round(2 ** 31 - 1), 'minorSpecial'],
    [2 ** 31, 'minorSpecial'],
    [-(2 ** 31), 'minorSpecial'],
    [2 ** 32, 'minorSpecial'],
    // Thresholds for the exponent notation in String(value)
    [round(1e21), 'minorSpecial'],
    [round(1e-7), 'minorSpecial'],
  ];
}

/** Share of the integers of any magnitude being generated out of base 2, others come from base 10 */
const integerBase2Share = 0.6;
/** Among integers of a given number of digits, share of the smallest one: a power of the base */
const integerSmallestShare = 0.2;
/** Among integers of a given number of digits, share of the largest one: a power of the base minus one */
const integerLargestShare = 0.15;
/** Number of distinct integers a range must hold to give their full weights to the modes made of integers */
const integerFullWeightThreshold = 10;
/** Decimal numbers: cumulated shares of the numbers having 1, 2 and 3 decimals */
const decimalCumulatedShares = [0.3, 0.75, 1];
/** Decimal numbers: largest number of significant digits (extended if the range requires more) */
const decimalMaxDigits = 5;
/** Decimal numbers: no decimal number above that number of significant digits */
const decimalMaxDigitsLimit = 9;
/** Among decimal numbers of a given number of digits, share of the largest one: only made of 9 */
const decimalLargestShare = 0.1;
/** Among decimal numbers of a given number of digits, share of the ones ending by 5: ties when rounding them */
const decimalTieShare = 0.25;
/** Numbers at human scale: smallest and largest magnitudes */
const humanScaleMinExponent = -10;
const humanScaleMaxExponent = 21;
const humanScaleMin = 2 ** humanScaleMinExponent;
const humanScaleMax = 2 ** humanScaleMaxExponent;

const powersOf2: number[] = [];
for (let exponent = 0; exponent <= 53; ++exponent) {
  powersOf2.push(2 ** exponent);
}
const powersOf10: number[] = [];
for (let exponent = 0; exponent <= 16; ++exponent) {
  powersOf10.push(10 ** exponent);
}

/**
 * Compute the largest exponent such that: powers[exponent] <= value
 * @param powers - Powers of 2 or powers of 10
 * @param value - Value greater or equal to 1 and strictly smaller than the last power
 */
function floorLog(powers: number[], value: number): number {
  const exponent = Math.floor(powers === powersOf2 ? Math.log2(value) : Math.log10(value)); // may be off by one due to rounding errors
  if (powers[exponent] > value) return exponent - 1;
  if (powers[exponent + 1] <= value) return exponent + 1;
  return exponent;
}

/**
 * Check whether or not a value (NaN excluded) belongs to the range
 */
function isInRange(value: number, range: FloatingPointRange): boolean {
  if (value < range.min || value > range.max || (range.noInteger && Number.isInteger(value))) {
    return false;
  }
  if (value === 0) {
    // -0 is smaller than +0: it is out-of-range when min is +0, and +0 is out-of-range when max is -0
    return Object.is(value, -0) ? !Object.is(range.min, 0) : !Object.is(range.max, -0);
  }
  return true;
}

/**
 * Check whether or not a value (NaN included) is accepted by the range
 */
function isAccepted(value: number, range: FloatingPointRange): boolean {
  return value !== value ? range.withNaN : isInRange(value, range);
}

/**
 * Uniform value in range 0 (included) to 1 (excluded) with as many bits as the format can hold
 */
function nextUniform(mrng: Random, format: FloatingPointFormat): number {
  if (format.integerBits <= 26) {
    const numValues = powersOf2[format.integerBits];
    return mrng.nextInt(0, numValues - 1) / numValues;
  }
  return (mrng.nextInt(0, 0x3ffffff) * 0x4000000 + mrng.nextInt(0, 0x3ffffff)) / 0x10000000000000;
}

/**
 * Produce a value of the requested sign (1 or -1) for the range or undefined if there is none
 */
type SignedGenerator = (
  sign: number,
  format: FloatingPointFormat,
  mrng: Random,
  position: number,
  range: FloatingPointRange,
) => number | undefined;

/**
 * Mode deriving the sign of its values from the position: the first half of the positions is for positive values.
 * Whenever there is no value of the selected sign in the range, the mode falls back on the other sign.
 */
function signedMode(next: SignedGenerator, format: FloatingPointFormat): ModeGenerator<FloatingPointRange> {
  return (mrng, position, range) => {
    const subPosition = position < 0.5 ? position * 2 : position * 2 - 1;
    // Ranges without any strictly positive (resp. negative) value directly go for the other sign
    if (!(range.max > 0)) {
      return next(-1, format, mrng, subPosition, range);
    }
    if (!(range.min < 0)) {
      return next(1, format, mrng, subPosition, range);
    }
    const sign = position < 0.5 ? 1 : -1;
    return next(sign, format, mrng, subPosition, range) ?? next(-sign, format, mrng, subPosition, range);
  };
}

/** Smallest integer (out of zero) of the requested sign in the range, in absolute value */
function minIntegerAbs(sign: number, range: FloatingPointRange): number {
  return Math.max(Math.ceil(sign === 1 ? range.min : -range.max), 1);
}

/** Largest integer of the requested sign in the range, in absolute value, limited to the integers without any hole */
function maxIntegerAbs(sign: number, format: FloatingPointFormat, range: FloatingPointRange): number {
  return range.noInteger
    ? 0
    : Math.min(Math.floor(sign === 1 ? range.max : -range.min), powersOf2[format.integerBits] - 1);
}

/**
 * Integer value of small magnitude
 */
function nextSmallInteger(
  sign: number,
  format: FloatingPointFormat,
  mrng: Random,
  position: number,
  range: FloatingPointRange,
): number | undefined {
  const min = minIntegerAbs(sign, range);
  const max = Math.min(maxIntegerAbs(sign, format, range), 100);
  // Ranges with a few integers do not use the full weight of the mode
  if (!(position * integerFullWeightThreshold < max - min + 1)) {
    return undefined;
  }
  return sign * mrng.nextInt(min, max);
}

/**
 * Integer value of any magnitude: uniform on the number of digits it has in base 2 or 10
 */
function nextInteger(
  sign: number,
  format: FloatingPointFormat,
  mrng: Random,
  rawPosition: number,
  range: FloatingPointRange,
): number | undefined {
  const min = minIntegerAbs(sign, range);
  const max = maxIntegerAbs(sign, format, range);
  // Ranges with a few integers do not use the full weight of the mode
  const usedShare = Math.min((max - min + 1) / integerFullWeightThreshold, 1);
  if (!(rawPosition < usedShare)) {
    return undefined;
  }
  const basePosition = rawPosition / usedShare;
  const powers = basePosition < integerBase2Share ? powersOf2 : powersOf10;
  const position =
    basePosition < integerBase2Share
      ? basePosition / integerBase2Share
      : (basePosition - integerBase2Share) / (1 - integerBase2Share);
  // All the integers having the same number of digits: from powers[exponent] to powers[exponent + 1] - 1
  const minExponent = floorLog(powers, min);
  const numExponents = floorLog(powers, max) - minExponent + 1;
  const bucket = bucketOf(position, numExponents);
  const smallest = Math.max(min, powers[minExponent + bucket]);
  const largest = Math.min(max, powers[minExponent + bucket + 1] - 1);
  const positionInBucket = position * numExponents - bucket;
  if (positionInBucket < integerSmallestShare) {
    return sign * smallest;
  }
  if (positionInBucket < integerSmallestShare + integerLargestShare) {
    return sign * largest;
  }
  return sign * mrng.nextInt(smallest, largest);
}

/**
 * Number of digits of a strictly positive integer when written in base 10
 */
function numDigitsOf(value: number): number {
  let numDigits = 1;
  while (value >= powersOf10[numDigits]) {
    ++numDigits;
  }
  return numDigits;
}

/**
 * Decimal number: numerator / 10**numDecimals with numerator being an integer but not a multiple of 10**numDecimals,
 * the number of decimals being derived from the position
 */
function nextDecimal(
  sign: number,
  format: FloatingPointFormat,
  mrng: Random,
  rawPosition: number,
  range: FloatingPointRange,
): number | undefined {
  let numDecimals = 1;
  while (rawPosition >= decimalCumulatedShares[numDecimals - 1] && numDecimals < decimalCumulatedShares.length) {
    ++numDecimals;
  }
  const shareStart = numDecimals === 1 ? 0 : decimalCumulatedShares[numDecimals - 2];
  const position = Math.min(
    (rawPosition - shareStart) / (decimalCumulatedShares[numDecimals - 1] - shareStart),
    1 - Number.EPSILON,
  );
  const round = format.round;
  const divisor = powersOf10[numDecimals];
  // Absolute values have to be between minAbs and maxAbs
  const minAbs = sign === 1 ? range.min : -range.max;
  const maxAbs = sign === 1 ? range.max : -range.min;
  let minNumerator = minAbs > 0 ? Math.ceil(minAbs * divisor) : 1;
  let maxNumerator = Math.min(Math.floor(maxAbs * divisor), powersOf10[decimalMaxDigitsLimit] - 1);
  // Rounding errors may have slightly altered the bounds
  if (round(minNumerator / divisor) < minAbs) ++minNumerator;
  if (round(maxNumerator / divisor) > maxAbs) --maxNumerator;
  // Integer values are not decimal numbers, they have their own modes
  if (minNumerator % divisor === 0) ++minNumerator;
  if (maxNumerator % divisor === 0) --maxNumerator;
  if (!(minNumerator <= maxNumerator)) {
    return undefined; // no decimal number in the range or too many digits needed (not-a-number included)
  }
  // All the numerators having the same number of digits: from 10**(digits-1) to 10**digits - 1
  const minDigits = numDigitsOf(minNumerator);
  const preferredMaxDigits = Math.max(minDigits, decimalMaxDigits);
  const maxDigits = maxNumerator >= powersOf10[preferredMaxDigits - 1] ? preferredMaxDigits : numDigitsOf(maxNumerator);
  const numDigits = maxDigits - minDigits + 1;
  const bucket = bucketOf(position, numDigits);
  const smallest = Math.max(minNumerator, powersOf10[minDigits + bucket - 1]);
  const largest = Math.min(maxNumerator, powersOf10[minDigits + bucket] - 1);
  const positionInBucket = position * numDigits - bucket;
  let numerator = positionInBucket < decimalLargestShare ? largest : mrng.nextInt(smallest, largest);
  if (positionInBucket >= decimalLargestShare && positionInBucket < decimalLargestShare + decimalTieShare) {
    const tie = numerator - (numerator % 10) + 5;
    if (smallest <= tie && tie <= largest) numerator = tie;
  }
  if (numerator % divisor === 0) {
    // Integer values are not decimal numbers, we move to the next numerator:
    // it cannot go above largest as largest is never a multiple of divisor
    ++numerator;
  }
  const value = sign * round(numerator / divisor);
  return isInRange(value, range) ? value : undefined;
}

/**
 * Number at human scale: uniform on the exponent, then uniform among the values of the range sharing this exponent
 */
function nextHumanScale(
  sign: number,
  format: FloatingPointFormat,
  mrng: Random,
  position: number,
  range: FloatingPointRange,
): number | undefined {
  // Absolute values have to be between minAbs and maxAbs
  const minAbs = Math.max(sign === 1 ? range.min : -range.max, humanScaleMin);
  const maxAbs = Math.min(sign === 1 ? range.max : -range.min, humanScaleMax);
  if (!(minAbs < maxAbs)) {
    return undefined;
  }
  const minLog2 = minAbs === humanScaleMin ? humanScaleMinExponent : Math.log2(minAbs);
  const maxLog2 = maxAbs === humanScaleMax ? humanScaleMaxExponent : Math.log2(maxAbs);
  const exponent = Math.floor(minLog2 + position * (maxLog2 - minLog2));
  const smallest = Math.max(minAbs, 2 ** exponent);
  const largest = Math.min(maxAbs, 2 ** (exponent + 1));
  const value = sign * format.round(smallest + nextUniform(mrng, format) * (largest - smallest));
  return isInRange(value, range) ? value : undefined;
}

/**
 * Finite number sharing the exponent of the largest finite value: summing two of them with the same sign overflows
 */
function nextHuge(
  sign: number,
  format: FloatingPointFormat,
  mrng: Random,
  _position: number,
  range: FloatingPointRange,
): number | undefined {
  // Absolute values have to be between minAbs and maxAbs
  const minAbs = Math.max(sign === 1 ? range.min : -range.max, format.maxExponentValue);
  const maxAbs = Math.min(sign === 1 ? range.max : -range.min, format.maxValue);
  if (!(minAbs <= maxAbs)) {
    return undefined;
  }
  const value = sign * format.round(minAbs + nextUniform(mrng, format) * (maxAbs - minAbs));
  return isInRange(value, range) ? value : undefined;
}

/**
 * Subnormal number: uniform on the number of significant bits, then uniform among the subnormal values having it
 */
function nextTiny(
  sign: number,
  format: FloatingPointFormat,
  mrng: Random,
  position: number,
  range: FloatingPointRange,
): number | undefined {
  // Subnormal values are the multiples of minValue: from 1 * minValue to (2 ** subnormalBits - 1) * minValue
  const bits = 1 + bucketOf(position, format.subnormalBits);
  const min = Math.max(powersOf2[bits - 1], Math.ceil((sign === 1 ? range.min : -range.max) / format.minValue));
  const max = Math.min(powersOf2[bits] - 1, Math.floor((sign === 1 ? range.max : -range.min) / format.minValue));
  if (!(min <= max)) {
    return undefined;
  }
  const value = sign * mrng.nextInt(min, max) * format.minValue;
  return isInRange(value, range) ? value : undefined;
}

/**
 * Have both bounds been tightened? In other words: none of them is an infinity or the largest finite value
 */
function hasTightBounds(format: FloatingPointFormat, range: FloatingPointRange): boolean {
  const rangeLength = range.max - range.min;
  return (
    rangeLength > 0 && Number.isFinite(rangeLength) && range.min !== -format.maxValue && range.max !== format.maxValue
  );
}

/**
 * Number uniformly spread over the range for ranges having both bounds tightened, number at human scale for the others
 */
function nextContinuous(
  format: FloatingPointFormat,
  mrng: Random,
  position: number,
  range: FloatingPointRange,
): number | undefined {
  if (!hasTightBounds(format, range)) {
    const sign = position < 0.5 ? 1 : -1;
    const subPosition = position < 0.5 ? position * 2 : position * 2 - 1;
    return (
      nextHumanScale(sign, format, mrng, subPosition, range) ?? nextHumanScale(-sign, format, mrng, subPosition, range)
    );
  }
  const value = format.round(range.min + nextUniform(mrng, format) * (range.max - range.min));
  return isInRange(value, range) ? value : undefined;
}

/**
 * Value at the middle of the range for ranges having both bounds tightened, same as continuous for the others
 */
function nextMidpoint(
  format: FloatingPointFormat,
  mrng: Random,
  position: number,
  range: FloatingPointRange,
): number | undefined {
  if (hasTightBounds(format, range)) {
    const midpoint = format.round(range.min / 2 + range.max / 2);
    if (isInRange(midpoint, range)) {
      return midpoint;
    }
  }
  return nextContinuous(format, mrng, position, range);
}

function buildModes(format: FloatingPointFormat): ModeTable<FloatingPointRange> {
  const weights = floatingPointModeWeights[modeWeighting];

  // Modes to be used whenever the selected mode has no value fitting in the range
  const fallbackModes: Mode<FloatingPointRange>[] = [
    {
      weight: weights.fallback.continuous,
      generate: (mrng, position, range) => nextContinuous(format, mrng, position, range),
    },
    {
      weight: weights.fallback.midpoint,
      generate: (mrng, position, range) => nextMidpoint(format, mrng, position, range),
    },
    { weight: weights.fallback.bound, generate: (_mrng, _position, range) => range.min },
    { weight: weights.fallback.bound, generate: (_mrng, _position, range) => range.max },
    { weight: weights.fallback.edge, generate: (_mrng, _position, range) => range.afterMin() },
    { weight: weights.fallback.edge, generate: (_mrng, _position, range) => range.beforeMax() },
  ];
  const fallbackTable = new ModeTable(fallbackModes, weights.fallback.legacy, isAccepted, undefined);

  const modes: Mode<FloatingPointRange>[] = [];

  // Special values
  const specialValues: [number, number][] = [];
  for (const [value, weightName] of specialValuesFor(format)) {
    if (specialValues.some(([specialValue]) => Object.is(specialValue, value))) {
      continue; // special values can be equal once rounded, the first one wins
    }
    specialValues.push([value, weights[weightName]]);
    modes.push({ weight: weights[weightName], value });
  }

  // Bounds of the range: skipped when they already are special values of same or higher weight
  // Remark: includes considers -0 and +0 as equal, they share the same weight
  const specialsAtLeast = (weight: number): number[] =>
    specialValues.filter(([, specialWeight]) => specialWeight >= weight).map(([value]) => value);
  const notableSpecials = specialsAtLeast(weights.notable);
  const edgeSpecials = specialsAtLeast(weights.edge);
  const ifNotSpecial = (value: number, specials: number[]): number | undefined =>
    specials.includes(value) ? undefined : value;
  modes.push(
    { weight: weights.notable, generate: (_mrng, _position, range) => ifNotSpecial(range.min, notableSpecials) },
    { weight: weights.notable, generate: (_mrng, _position, range) => ifNotSpecial(range.max, notableSpecials) },
    { weight: weights.edge, generate: (_mrng, _position, range) => ifNotSpecial(range.afterMin(), edgeSpecials) },
    { weight: weights.edge, generate: (_mrng, _position, range) => ifNotSpecial(range.beforeMax(), edgeSpecials) },
  );

  // Families of values: the sign comes from the position
  modes.push(
    { weight: weights.huge, generate: signedMode(nextHuge, format) },
    { weight: weights.tiny, generate: signedMode(nextTiny, format) },
    { weight: weights.smallInteger, generate: signedMode(nextSmallInteger, format) },
    { weight: weights.integer, generate: signedMode(nextInteger, format) },
    { weight: weights.decimal, generate: signedMode(nextDecimal, format) },
    { weight: weights.humanScale, generate: signedMode(nextHumanScale, format) },
  );

  return new ModeTable(modes, weights.legacy, isAccepted, fallbackTable);
}

let doubleModesTable: ModeTable<FloatingPointRange> | undefined = undefined;
let floatModesTable: ModeTable<FloatingPointRange> | undefined = undefined;

/**
 * Table of modes producing the biased values of floating point numbers.
 *
 * Biased values are taken from one of the following modes:
 * - special values: NaN, zeros, 1, -1, smallest positive value, 0.5, 0.1, limits for integers...
 * - bounds of the range: min, max (the infinities by default) and their closest neighbours,
 * - huge values: the binade of the largest finite value (any sum of two of them with the same sign overflows),
 * - tiny values: the subnormal values (their inverse overflows),
 * - integer values: small ones or with a uniform number of digits in base 2 or 10 (favoring powers and powers minus one),
 * - decimal numbers: integers divided by 10, 100 or 1000 (favoring ties and values only made of 9),
 * - numbers at human scale: uniform exponent and uniform significand,
 * - legacy: biased values of the underlying arbitrary.
 *
 * Whenever the selected mode has no value fitting in the range, the value is derived from the range itself:
 * one of its bounds or their closest neighbours, the value at its middle or a value uniformly spread over it.
 *
 * @param format - The targeted floating point format: {@link doubleFormat} or {@link floatFormat}
 */
function floatingPointModes(format: FloatingPointFormat): ModeTable<FloatingPointRange> {
  if (format === doubleFormat) {
    if (doubleModesTable === undefined) {
      doubleModesTable = buildModes(doubleFormat);
    }
    return doubleModesTable;
  }
  if (floatModesTable === undefined) {
    floatModesTable = buildModes(floatFormat);
  }
  return floatModesTable;
}

/**
 * Arbitrary of floating point numbers built on top of an arbitrary of indexes (the source arbitrary),
 * taking its biased values from the modes of its floating point format.
 * Values of the arbitrary of indexes are mapped to the same values: the bounds of the range and their neighbours
 * are the values at minIndex, maxIndex and next to them.
 *
 * Created for each call to the builder of the arbitrary: only min and max are computed upfront,
 * neighbours of the bounds are computed on demand.
 */
export class FloatingPointModeArbitrary<TIndex> extends ModeBiasedArbitrary<number> implements FloatingPointRange {
  private readonly modes: ModeTable<FloatingPointRange>;
  private afterMinValue: number | undefined = undefined;
  private beforeMaxValue: number | undefined = undefined;

  /**
   * @param sourceBuilder - Build the source arbitrary: the arbitrary of indexes mapped to the same values, out of any bias
   * @param format - Floating point format of the values
   * @param min - Smallest value, -0 being considered as smaller than +0
   * @param max - Largest value, +0 being considered as larger than -0
   * @param withNaN - Is NaN accepted?
   * @param noInteger - When true, integer values are excluded from the range
   * @param minIndex - Index corresponding to min
   * @param maxIndex - Index corresponding to max
   * @param valueAt - Compute the value corresponding to the index shifted by offset
   */
  constructor(
    private readonly sourceBuilder: (arb: FloatingPointModeArbitrary<TIndex>) => Arbitrary<number>,
    format: FloatingPointFormat,
    readonly min: number,
    readonly max: number,
    readonly withNaN: boolean,
    readonly noInteger: boolean,
    readonly minIndex: TIndex,
    readonly maxIndex: TIndex,
    private readonly valueAt: (index: TIndex, offset: number) => number,
  ) {
    super();
    this.modes = floatingPointModes(format);
  }

  protected buildSource(): Arbitrary<number> {
    return this.sourceBuilder(this);
  }

  protected nextBiased(mrng: Random, position: number): number | undefined {
    return this.modes.next(mrng, position, this);
  }

  protected fromBiased(biasedNumber: number): number {
    return biasedNumber;
  }

  afterMin(): number {
    if (this.afterMinValue === undefined) {
      this.afterMinValue = Object.is(this.min, this.max) ? this.min : this.valueAt(this.minIndex, 1);
    }
    return this.afterMinValue;
  }

  beforeMax(): number {
    if (this.beforeMaxValue === undefined) {
      this.beforeMaxValue = Object.is(this.min, this.max) ? this.max : this.valueAt(this.maxIndex, -1);
    }
    return this.beforeMaxValue;
  }
}
