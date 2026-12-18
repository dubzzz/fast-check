import type { Random } from '../../../random/generator/Random.js';
import { biasNumericRange, bigIntLogLike } from './BiasNumericRange.js';

/**
 * Weights of the modes making the biased branch of integer-like arbitraries.
 *
 * The first ones are shares: the probability for the biased branch to select the mode whenever applicable to the range.
 * With the default 100 runs and independent selectors, the probability p100 to see the mode at least once is around
 * 1 - exp(-34.75 * share): 99% for 0.13, 95% for 0.085, 90% for 0.066, 50% for 0.02.
 *
 * The last ones are relative weights: these modes share what is left by the first ones in proportion of their weights.
 * What is left must remain large: values close to the target are the ones combining best between several arbitraries
 * (two or three small values related to each other), each mode taking a share is paid by such combinations.
 *
 * Some of them depend on the width of the range: from narrow, a few values, to wide, at least as many magnitudes as
 * a 32-bit integer (see {@link WideRangeBitLengths}). In a narrow range bounds have been chosen with care: they come
 * first and so do their neighbours. In a wide range bounds are more the limits of a type than the ones of the
 * values: they come second, their neighbours are barely special and the magnitude of the values starts to matter.
 */
type IntegerBiasWeights = {
  /** Share of an exact value: the target of the shrinker, zero when in range otherwise the bound closest to zero */
  target: number;
  /** Share of an exact value in a narrow range: each bound not being the target */
  boundNarrow: number;
  /** Share of an exact value in a wide range: each bound not being the target */
  boundWide: number;
  /** Share of an exact value: each bound not being the target and not chosen by the user (default of bigInt) */
  defaultBound: number;
  /** Share of an exact value: each of target - 1 and target + 1 */
  targetNeighbour: number;
  /** Share of an exact value in a narrow range: each of min + 1 and max - 1, none for a bound not chosen by the user */
  boundNeighbourNarrow: number;
  /** Share of an exact value in a wide range: each of min + 1 and max - 1, none for a bound not chosen by the user */
  boundNeighbourWide: number;
  /** Share of each family of {@link NumberBoundaries}: split between the values of the family being in the range */
  numberBoundaries: readonly number[];
  /** Share of the family of {@link BigIntBoundaries}: split between the values of the family being in the range */
  bigIntBoundaries: number;
  /**
   * Relative weight in a wide range, fades to zero in a narrow range:
   * values whose distance to the target has a uniformly chosen bit-length
   */
  magnitude: number;
  /** Relative weight: values close to the target */
  nearTarget: number;
  /** Relative weight: values close to each bound not being the target, none for a bound not chosen by the user */
  nearBound: number;
};

/**
 * Known weightings
 */
type IntegerBiasWeightingName = 'iid' | 'stratified';

const Weightings: Readonly<Record<IntegerBiasWeightingName, Readonly<IntegerBiasWeights>>> = {
  /**
   * Tuned for selectors of mode being independent from one run to another.
   *
   * For a wide range such as the one of fc.integer(), p100 is about 99% for the target, 90% for its neighbours, 93%
   * for the bounds (99% in narrow ranges), 34% for their neighbours (90% in narrow ranges), 92% to see one value of
   * the family of binary formats, 98.5% to see a value with 32 <= |x| <= 10 ** 6. What is left goes for 78% to the
   * values close to the target: about 38% of the biased branch, so that two or three small values needed together
   * remain frequent (two in [2, 31]: 82%, three: 41%). Each point of share taken from them costs about two points of
   * p100 to such combinations.
   */
  iid: {
    target: 0.12,
    boundNarrow: 0.132,
    boundWide: 0.075,
    defaultBound: 0.005,
    targetNeighbour: 0.06,
    boundNeighbourNarrow: 0.068,
    boundNeighbourWide: 0.012,
    numberBoundaries: [0.11, 0.07, 0.025],
    bigIntBoundaries: 0.2,
    magnitude: 2.4,
    nearTarget: 10,
    nearBound: 0.4,
  },
  /**
   * Tuned for selectors of mode being evenly spread over the runs of a block of 100 runs.
   *
   * Around 34 selectors of such block end up into the biased branch: any mode or any sub-choice of a mode owning 1/34
   * of the selectors gets hit in each block. Weights are expressed for 34 selectors.
   */
  stratified: {
    target: 2 / 34,
    boundNarrow: 2 / 34,
    boundWide: 1 / 34,
    defaultBound: 0,
    targetNeighbour: 1 / 34,
    boundNeighbourNarrow: 1 / 34,
    boundNeighbourWide: 0,
    numberBoundaries: [2 / 34, 2 / 34, 2 / 34],
    bigIntBoundaries: 6 / 34,
    magnitude: 10,
    nearTarget: 6,
    nearBound: 3,
  },
};

/**
 * Weighting applied by the arbitraries
 */
const ActiveWeighting: IntegerBiasWeightingName = 'iid';

/**
 * A range is wide as soon as it offers this number of bit-lengths to the mode based on the magnitude:
 * the ones of the distances from 2 to 2 ** 31 - 1
 */
const WideRangeBitLengths = 30;

/**
 * Number of bit-lengths left to the unbiased branch by the mode based on the magnitude: the largest bit-lengths of the
 * range get at least 1/32 of the uniform draws each, several times per block of 100 runs, without any bias
 */
const UniformlyCoveredBitLengths = 4;

/** Flag for a lower bound not chosen by the user but defaulted by the arbitrary */
export const DefaultedMin = 1;
/** Flag for an upper bound not chosen by the user but defaulted by the arbitrary */
export const DefaultedMax = 2;

/**
 * Number of bits needed to write the positive integer n: 0 for 0, 1 for 1, 2 for 2 and 3, 3 for 4 to 7...
 */
function integerBitLength(n: number): number {
  let bits = 0;
  while (n >= 0x100000000) {
    // Only for integers beyond 2 ** 32: exact as a division by a power of two
    n = Math.floor(n / 0x100000000);
    bits += 32;
  }
  return bits + 32 - Math.clz32(n);
}

/**
 * Exact power of two for a positive exponent
 */
function powerOfTwo(exponent: number): number {
  let power = 1;
  for (; exponent > 30; exponent -= 30) {
    power *= 0x40000000;
  }
  return power * (1 << exponent);
}

/**
 * Number of bits needed to write the positive bigint n: 0 for 0n, 1 for 1n, 2 for 2n and 3n, 3 for 4n to 7n...
 */
function bigIntBitLength(n: bigint): number {
  const approximation = Number(n); // rounded to the nearest: it may reach the next power of two
  if (approximation < 0x100000000) {
    return integerBitLength(approximation);
  }
  if (approximation === Number.POSITIVE_INFINITY) {
    return n.toString(16).length * 4 - Math.clz32(Number.parseInt(n.toString(16)[0], 16)) + 28;
  }
  const bits = integerBitLength(approximation);
  if (approximation <= Number.MAX_SAFE_INTEGER || approximation !== powerOfTwo(bits - 1)) {
    return bits; // exact conversion, or rounding that cannot have reached the next power of two
  }
  return n < 1n << BigInt(bits - 1) ? bits - 1 : bits;
}

/**
 * From 0 for the narrowest ranges to 1 for wide ones, given the number of bits of the largest distances to the target
 */
function rangeWidth(positiveBits: number, negativeBits: number): number {
  const buckets = (positiveBits > negativeBits ? positiveBits : negativeBits) - 1;
  return buckets <= 0 ? 0 : buckets >= WideRangeBitLengths ? 1 : buckets / WideRangeBitLengths;
}

/**
 * Number of buckets of ModeMagnitude on one side of the target: one per bit-length starting at 2 bits,
 * up to the bit-length of the largest distance but without the ones left to the unbiased branch
 */
function magnitudeBuckets(sideBits: number, topBits: number): number {
  const bits = sideBits < topBits ? sideBits : topBits;
  return bits > 1 ? bits - 1 : 0;
}

/**
 * Add the opposite of each value and sort the whole
 * @param positives - Strictly positive values sorted in ascending order
 */
function mirrored<NType extends number | bigint>(positives: NType[]): NType[] {
  return [...positives.map((value) => -value as NType).reverse(), ...positives];
}

/**
 * For each exponent k: 2 ** k - 1, 2 ** k, 2 ** k + 1 and their opposites
 * Limited to safe integers
 */
function buildPowerOfTwoBoundaries(exponents: number[]): number[] {
  const positives: number[] = [];
  for (const exponent of exponents) {
    const power = powerOfTwo(exponent);
    for (const value of [power - 1, power, power + 1]) {
      if (value <= Number.MAX_SAFE_INTEGER) {
        positives.push(value);
      }
    }
  }
  return mirrored(positives);
}

/**
 * For each k from 1 to 15: 10 ** k - 1, 10 ** k and their opposites
 */
function buildPowerOfTenBoundaries(): number[] {
  const positives: number[] = [];
  for (let exponent = 1, power = 10; exponent <= 15; ++exponent, power *= 10) {
    positives.push(power - 1, power);
  }
  return mirrored(positives);
}

/**
 * Families of representation boundaries for number, each sorted in ascending order and never containing -1, 0 or 1:
 * - the ones of the language itself: int32, uint32 and safe integers
 * - the ones of binary formats: int8, uint8, int16, uint16 and integers exactly held by float32
 * - the ones of the decimal notation: changes of the number of digits
 */
const NumberBoundaries: readonly (readonly number[])[] = [
  /* @__PURE__ */ buildPowerOfTwoBoundaries([31, 32, 53]),
  /* @__PURE__ */ buildPowerOfTwoBoundaries([7, 8, 15, 16, 24]),
  /* @__PURE__ */ buildPowerOfTenBoundaries(),
];

/**
 * For each exponent k: 2n ** k - 1n, 2n ** k, 2n ** k + 1n and their opposites
 * Plus the second neighbour of Number.MAX_SAFE_INTEGER and its opposite
 */
function buildBigIntBoundaries(exponents: number[]): bigint[] {
  const positives: bigint[] = [];
  for (const exponent of exponents) {
    const power = 1n << BigInt(exponent);
    if (exponent === 53) {
      positives.push(power - 2n); // Number.MAX_SAFE_INTEGER - 1
    }
    positives.push(power - 1n, power, power + 1n);
  }
  return mirrored(positives);
}

/**
 * Representation boundaries for bigint, sorted in ascending order and never containing -1n, 0n or 1n:
 * the ones of the conversions from and to other numeric types: int32, uint32, safe integers, int64, uint64
 */
const BigIntBoundaries: readonly (readonly bigint[])[] = [/* @__PURE__ */ buildBigIntBoundaries([31, 32, 53, 63, 64])];

/**
 * Values of {@link BigIntBoundaries} minus one and plus one: comparing them to min and max is the same as comparing
 * the values to min + 1 and max - 1, without having to compute these bigints
 */
const BigIntBoundariesMinusOne: readonly (readonly bigint[])[] = /* @__PURE__ */ BigIntBoundaries.map((family) =>
  family.map((value) => value - 1n),
);
const BigIntBoundariesPlusOne: readonly (readonly bigint[])[] = /* @__PURE__ */ BigIntBoundaries.map((family) =>
  family.map((value) => value + 1n),
);

/**
 * Number of exact values offered by the biased branch, in order of priority: the target, min, max, target - 1,
 * target + 1, min + 1 and max - 1 (see {@link biasedPointIndex})
 */
const NumPoints = 7;

/**
 * Number of the first selectors owned by exact values: they own the selectors from 0 (included) up to this limit
 * (excluded) and the other modes own the next ones
 */
function pointsLimit(pointLimits: readonly number[]): number {
  return pointLimits[NumPoints - 1];
}

/**
 * Index of the exact value owning the selector, -1 if the selector is beyond the exact values
 * @param pointLimits - Upper limit (excluded) of the selectors owned by each exact value, cumulated, in their order of
 * priority: the target, min, max, target - 1, target + 1, min + 1 and max - 1. A value out of range or equal to a
 * previous one owns no selector: its limit is the one of the previous value.
 */
export function biasedPointIndex(pointLimits: readonly number[], selector: number): number {
  for (let index = 0; index !== NumPoints; ++index) {
    if (selector < pointLimits[index]) {
      return index;
    }
  }
  return -1;
}

/**
 * Target of the shrinker: zero when in range, otherwise the bound closest to zero
 */
function integerTarget(min: number, max: number): number {
  return min <= 0 && max >= 0 ? 0 : min < 0 ? max : min;
}

/**
 * Target of the shrinker: zero when in range, otherwise the bound closest to zero
 */
function bigIntTarget(min: bigint, max: bigint): bigint {
  return min <= 0n && max >= 0n ? 0n : min < 0n ? max : min;
}

/**
 * Exact value of the given index for integers (see {@link biasedPointIndex} for the order)
 */
export function biasedIntegerPoint(index: number, min: number, max: number): number {
  switch (index) {
    case 0:
      return integerTarget(min, max);
    case 1:
      return min;
    case 2:
      return max;
    case 3:
      return integerTarget(min, max) - 1;
    case 4:
      return integerTarget(min, max) + 1;
    case 5:
      return min + 1;
    default:
      return max - 1;
  }
}

/**
 * Exact value of the given index for bigints (see {@link biasedPointIndex} for the order)
 */
export function biasedBigIntPoint(index: number, min: bigint, max: bigint): bigint {
  switch (index) {
    case 0:
      return bigIntTarget(min, max);
    case 1:
      return min;
    case 2:
      return max;
    case 3:
      return bigIntTarget(min, max) - 1n;
    case 4:
      return bigIntTarget(min, max) + 1n;
    case 5:
      return min + 1n;
    default:
      return max - 1n;
  }
}

/**
 * Upper limits of the selectors of the exact values, see {@link biasedPointIndex}
 *
 * Each exact value has to be in range and different from the previous ones: knowing that the target is either zero,
 * min or max, it only depends on the distances from min to the target and from the target to max. As an example,
 * min + 1 is not the target, not target - 1 and not target + 1 if and only if target - min is strictly above 2.
 *
 * @param below - Distance from min to the target, capped to 3
 * @param above - Distance from the target to max, capped to 3
 */
function pointLimitsFor(
  weights: IntegerBiasWeights,
  width: number,
  defaultedBounds: number,
  below: number,
  above: number,
): number[] {
  if (below === 0 && above === 0) {
    return [1, 1, 1, 1, 1, 1, 1]; // min equals max: the target owns all the selectors
  }
  const boundShare = weights.boundNarrow + (weights.boundWide - weights.boundNarrow) * width;
  const boundNeighbourShare =
    weights.boundNeighbourNarrow + (weights.boundNeighbourWide - weights.boundNeighbourNarrow) * width;
  const minShare = (defaultedBounds & DefaultedMin) !== 0 ? weights.defaultBound : boundShare;
  const maxShare = (defaultedBounds & DefaultedMax) !== 0 ? weights.defaultBound : boundShare;
  const afterMinShare = (defaultedBounds & DefaultedMin) !== 0 ? 0 : boundNeighbourShare;
  const beforeMaxShare = (defaultedBounds & DefaultedMax) !== 0 ? 0 : boundNeighbourShare;
  const limitTarget = weights.target;
  const limitMin = limitTarget + (below > 0 ? minShare : 0);
  const limitMax = limitMin + (above > 0 ? maxShare : 0);
  const limitBelowTarget = limitMax + (below > 1 ? weights.targetNeighbour : 0);
  const limitAboveTarget = limitBelowTarget + (above > 1 ? weights.targetNeighbour : 0);
  const limitAfterMin = limitAboveTarget + (below > 2 ? afterMinShare : 0);
  const limitBeforeMax = limitAfterMin + (above > 2 ? beforeMaxShare : 0);
  return [limitTarget, limitMin, limitMax, limitBelowTarget, limitAboveTarget, limitAfterMin, limitBeforeMax];
}

/**
 * Build the upper limits of the selectors of the exact values of the biased branch for integers in the range min
 * (included) to max (included), see {@link biasedPointIndex}
 */
export function buildBiasedIntegerPoints(
  min: number,
  max: number,
  weighting: IntegerBiasWeightingName = ActiveWeighting,
): number[] {
  const target = integerTarget(min, max);
  const below = target - min;
  const above = max - target;
  const width = rangeWidth(integerBitLength(above > 0 ? above - 1 : 0), integerBitLength(below > 0 ? below - 1 : 0));
  return pointLimitsFor(Weightings[weighting], width, 0, below < 3 ? below : 3, above < 3 ? above : 3);
}

/**
 * Build the upper limits of the selectors of the exact values of the biased branch for bigints in the range min
 * (included) to max (included), see {@link biasedPointIndex}
 * @param defaultedBounds - Flags {@link DefaultedMin} and {@link DefaultedMax} for bounds not chosen by the user
 */
export function buildBiasedBigIntPoints(
  min: bigint,
  max: bigint,
  defaultedBounds: number = 0,
  weighting: IntegerBiasWeightingName = ActiveWeighting,
): number[] {
  const target = bigIntTarget(min, max);
  // Only the bit-lengths up to the ones of wide ranges matter: distances are capped and approximated by numbers,
  // exact below 2 ** 53. Subtractions of bigints are only needed when the target is a bound different from zero.
  const below = target === min ? 0 : target === 0n ? -Number(min) : Number(target - min);
  const above = target === max ? 0 : target === 0n ? Number(max) : Number(max - target);
  const width = rangeWidth(
    above < 0x80000000 ? integerBitLength(above > 0 ? above - 1 : 0) : 32,
    below < 0x80000000 ? integerBitLength(below > 0 ? below - 1 : 0) : 32,
  );
  return pointLimitsFor(Weightings[weighting], width, defaultedBounds, below < 3 ? below : 3, above < 3 ? above : 3);
}

/**
 * Number of values of the second half of a family lower than threshold, or lower than or equal to it when inclusive
 */
function countPositiveIntegersBelow(family: readonly number[], threshold: number, inclusive: boolean): number {
  const half = family.length >> 1;
  if (threshold < family[half] || (!inclusive && threshold === family[half])) {
    return 0; // below all the values: the most common case for narrow ranges
  }
  let lower = half;
  let upper = family.length;
  while (lower !== upper) {
    const middle = (lower + upper) >>> 1;
    if (family[middle] < threshold || (inclusive && family[middle] === threshold)) {
      lower = middle + 1;
    } else {
      upper = middle;
    }
  }
  return lower - half;
}

/**
 * Number of values of a family lower than or equal to threshold, or strictly lower than it when strict
 * @param family - Sorted family made of the opposites of the strictly positive values of its second half then of them
 */
function countIntegersBelow(family: readonly number[], threshold: number, strict: boolean): number {
  const half = family.length >> 1;
  if (strict ? threshold > 0 : threshold >= 0) {
    return half + countPositiveIntegersBelow(family, threshold, !strict);
  }
  return half - countPositiveIntegersBelow(family, -threshold, strict);
}

/**
 * Number of values lower than or equal to threshold (or strictly lower when strict is true)
 * @param values - Values sorted in ascending order, made of negative values then of as many positive values
 */
function countBigIntsBelow(values: readonly bigint[], threshold: bigint, strict: boolean): number {
  let lower = 0;
  let upper = values.length;
  const half = upper >> 1;
  if (
    strict
      ? values[half - 1] < threshold && threshold <= values[half]
      : values[half - 1] <= threshold && threshold < values[half]
  ) {
    return half; // between the negative values and the positive ones: the most common case for narrow ranges
  }
  while (lower !== upper) {
    const middle = (lower + upper) >>> 1;
    if (values[middle] < threshold || (!strict && values[middle] === threshold)) {
      lower = middle + 1;
    } else {
      upper = middle;
    }
  }
  return lower;
}

/**
 * Layout of the other modes of the biased branch, made of numbers stored in the order of their selectors:
 * - the limit of the selectors of the exact values: the first mode owns the selectors starting at this one,
 * - one triple per family of boundaries of the type (values strictly between min + 1 and max - 1, so that they never
 *   collide with exact values as either the target is a bound or it is zero, and -1, 0 and 1 are not boundaries):
 *   upper limit (excluded) of the selectors of the family, index of its first value in range, number of values in range
 *   (a family without values in range owns no selector: its limit is the previous one),
 * - the magnitudes: upper limit of their selectors, number of buckets above the target then below it, one per number
 *   of bits of the distance to the target starting at 2 bits,
 * - three pairs for the ranges, the one close to the target then the ones close to the bounds: upper limit of the
 *   selectors of the range, index of its smallest value in the values of the modes (its largest value being the next
 *   one). The last range having a weight goes up to 1 (whatever the rounding errors), the next ones own no selector.
 * The values of the modes are the target, the largest distances to the target above it and below it offered by
 * the magnitudes, then the smallest and largest values of each range (or min and max for bigints, see
 * {@link generateBiasedBigInt}).
 */
const LayoutStart = 0;
const LayoutBoundaries = 1;
const ValueTarget = 0;
const ValuePositiveSpan = 1;
const ValueNegativeSpan = 2;
const ValueRanges = 3;
/** For bigints, the values of the ranges are only computed when needed from min and max, stored instead of them */
const ValueBigIntMin = 3;
const ValueBigIntMax = 4;

/**
 * Other modes of the biased branch of integers: they own the selectors left by the exact values.
 * Built on the first biased generation of an arbitrary needing them, as a single array of numbers: the layout of the
 * modes (see {@link LayoutStart}) for three families of boundaries, then their values starting at IntegerValues.
 */
export type BiasedIntegerModes = number[];
const IntegerValues = LayoutBoundaries + 3 * 3 + 3 + 3 * 2;

/**
 * Other modes of the biased branch of bigints: they own the selectors left by the exact values.
 * Built on the first biased generation of an arbitrary needing them.
 */
export type BiasedBigIntModes = {
  /** Layout of the modes, see {@link LayoutStart} */
  layout: number[];
  /** Values of the modes, see {@link LayoutStart} */
  values: bigint[];
};

/**
 * Upper limits of the selectors of the magnitudes and of the three ranges: they share what is left by the exact values
 * and the boundaries in proportion of their weights, see {@link LayoutStart}
 * @returns The limits of the magnitudes and of the three ranges (close to the target, then close to the bounds)
 */
function leftModesLimits(
  shares: number,
  magnitudeWeight: number,
  nearTarget: number,
  firstNearBound: number,
  secondNearBound: number,
): [number, number, number, number] {
  const scale = (1 - shares) / (magnitudeWeight + nearTarget + firstNearBound + secondNearBound);
  const magnitudeLimit = shares + magnitudeWeight * scale;
  const nearTargetLimit = firstNearBound + secondNearBound > 0 ? magnitudeLimit + nearTarget * scale : 1;
  const firstNearBoundLimit = secondNearBound > 0 ? nearTargetLimit + firstNearBound * scale : 1;
  return [magnitudeLimit, nearTargetLimit, firstNearBoundLimit, 1];
}

/**
 * Build the other modes of the biased branch for integers in the range min (included) to max (included)
 *
 * Modes not applicable to the range own no selector: family of boundaries without any value strictly between
 * min + 1 and max - 1, no distance to offer for the magnitude... What is not taken by the exact values and by the
 * families of boundaries is shared between the magnitudes and the ranges close to the target and to the bounds.
 * As a consequence the narrower the range the more it relies on exact values and on these ranges.
 *
 * @param min - Lower bound of the range (included)
 * @param max - Upper bound of the range (included), strictly greater than min
 * @param pointLimits - Limits of the exact values built for the same range and weighting
 */
export function buildBiasedIntegerModes(
  min: number,
  max: number,
  pointLimits: readonly number[],
  weighting: IntegerBiasWeightingName = ActiveWeighting,
): BiasedIntegerModes {
  const weights = Weightings[weighting];
  const target = integerTarget(min, max);
  // Distances to the target offered by the magnitudes: from 2 to the last one before the bound
  const positiveSpan = target < max ? max - 1 - target : 0;
  const negativeSpan = min < target ? target - min - 1 : 0;
  const positiveBits = integerBitLength(positiveSpan);
  const negativeBits = integerBitLength(negativeSpan);
  const topBits = integerBitLength(max - min) - UniformlyCoveredBitLengths;
  const positiveBuckets = magnitudeBuckets(positiveBits, topBits);
  const negativeBuckets = magnitudeBuckets(negativeBits, topBits);
  const magnitudeWeight =
    positiveBuckets + negativeBuckets !== 0 ? weights.magnitude * rangeWidth(positiveBits, negativeBits) : 0;
  // The three families of boundaries: language, binary formats, decimal notation
  const start = pointsLimit(pointLimits);
  const fromLanguage = countIntegersBelow(NumberBoundaries[0], min + 1, false);
  const countLanguage = countIntegersBelow(NumberBoundaries[0], max - 1, true) - fromLanguage;
  const fromBinary = countIntegersBelow(NumberBoundaries[1], min + 1, false);
  const countBinary = countIntegersBelow(NumberBoundaries[1], max - 1, true) - fromBinary;
  const fromDecimal = countIntegersBelow(NumberBoundaries[2], min + 1, false);
  const countDecimal = countIntegersBelow(NumberBoundaries[2], max - 1, true) - fromDecimal;
  const limitLanguage = start + (countLanguage > 0 ? weights.numberBoundaries[0] : 0);
  const limitBinary = limitLanguage + (countBinary > 0 ? weights.numberBoundaries[1] : 0);
  const limitDecimal = limitBinary + (countDecimal > 0 ? weights.numberBoundaries[2] : 0);
  // Ranges close to the target and to the bounds, the first one being the one close to the target:
  // the ones of biasNumericRange with an exact logarithm (the third one owning no selector when there are only two)
  let rangeBounds: [number, number, number, number, number, number];
  let limits: [number, number, number, number];
  if (min < 0 && max > 0) {
    const logMin = integerBitLength(-min) - 1;
    const logMax = integerBitLength(max) - 1;
    rangeBounds = [-logMin, logMax, max - logMax, max, min, min + logMin];
    limits = leftModesLimits(limitDecimal, magnitudeWeight, weights.nearTarget, weights.nearBound, weights.nearBound);
  } else {
    const logGap = integerBitLength(max - min) - 1;
    rangeBounds =
      min < 0 ? [max - logGap, max, min, min + logGap, min, min] : [min, min + logGap, max - logGap, max, max, max];
    limits = leftModesLimits(limitDecimal, magnitudeWeight, weights.nearTarget, weights.nearBound, 0);
  }
  return [
    start,
    limitLanguage,
    fromLanguage,
    countLanguage,
    limitBinary,
    fromBinary,
    countBinary,
    limitDecimal,
    fromDecimal,
    countDecimal,
    limits[0],
    positiveBuckets,
    negativeBuckets,
    limits[1],
    ValueRanges,
    limits[2],
    ValueRanges + 2,
    limits[3],
    ValueRanges + 4,
    target,
    positiveSpan,
    negativeSpan,
    rangeBounds[0],
    rangeBounds[1],
    rangeBounds[2],
    rangeBounds[3],
    rangeBounds[4],
    rangeBounds[5],
  ];
}

/**
 * Build the other modes of the biased branch for bigints in the range min (included) to max (included)
 * @param min - Lower bound of the range (included)
 * @param max - Upper bound of the range (included), strictly greater than min
 * @param pointLimits - Limits of the exact values built for the same range, defaulted bounds and weighting
 * @param defaultedBounds - Flags {@link DefaultedMin} and {@link DefaultedMax} for bounds not chosen by the user
 */
export function buildBiasedBigIntModes(
  min: bigint,
  max: bigint,
  pointLimits: readonly number[],
  defaultedBounds: number = 0,
  weighting: IntegerBiasWeightingName = ActiveWeighting,
): BiasedBigIntModes {
  const weights = Weightings[weighting];
  const target = bigIntTarget(min, max);
  // Subtractions of bigints are expensive: the ones with zero are skipped
  const positiveSpan = target < max ? (target === 0n ? max - 1n : max - 1n - target) : 0n;
  const negativeSpan = min < target ? (target === 0n ? -1n - min : target - min - 1n) : 0n;
  const positiveBits = bigIntBitLength(positiveSpan);
  const negativeBits = bigIntBitLength(negativeSpan);
  const topBits = bigIntBitLength(min === 0n ? max : max - min) - UniformlyCoveredBitLengths;
  const positiveBuckets = magnitudeBuckets(positiveBits, topBits);
  const negativeBuckets = magnitudeBuckets(negativeBits, topBits);
  const magnitudeWeight =
    positiveBuckets + negativeBuckets !== 0 ? weights.magnitude * rangeWidth(positiveBits, negativeBits) : 0;
  const start = pointsLimit(pointLimits);
  // Values v strictly between min + 1 and max - 1: such that v - 1 > min and v + 1 < max
  const from = countBigIntsBelow(BigIntBoundariesMinusOne[0], min, false);
  const count = countBigIntsBelow(BigIntBoundariesPlusOne[0], max, true) - from;
  const limitBoundaries = start + (count > 0 ? weights.bigIntBoundaries : 0);
  // Ranges close to the target and to the bounds, the first one being the one close to the target:
  // nothing close to a bound not chosen by the user. Their values are only computed when needed (see
  // generateBiasedBigInt): the values of the modes only store min and max.
  const nearMin = (defaultedBounds & DefaultedMin) !== 0 ? 0 : weights.nearBound;
  const nearMax = (defaultedBounds & DefaultedMax) !== 0 ? 0 : weights.nearBound;
  const limits =
    min < 0n && max > 0n
      ? leftModesLimits(limitBoundaries, magnitudeWeight, weights.nearTarget, nearMax, nearMin)
      : leftModesLimits(limitBoundaries, magnitudeWeight, weights.nearTarget, min < 0n ? nearMin : nearMax, 0);
  return {
    layout: [
      start,
      limitBoundaries,
      from,
      count,
      limits[0],
      positiveBuckets,
      negativeBuckets,
      limits[1],
      ValueRanges,
      limits[2],
      ValueRanges + 2,
      limits[3],
      ValueRanges + 4,
    ],
    values: [target, positiveSpan, negativeSpan, min, max],
  };
}

/**
 * Derive a sub-choice from the position of the selector within the selectors owned by a mode
 *
 * @param selector - Selector of mode, in the range lower (included) to upper (excluded)
 * @param lower - Limit of the previous mode
 * @param upper - Limit of the mode
 * @param count - Number of sub-choices, at least one
 */
function subChoice(selector: number, lower: number, upper: number, count: number): number {
  const choice = Math.floor(((selector - lower) / (upper - lower)) * count);
  return choice < count ? choice : count - 1; // the division may round to 1
}

/**
 * Select the range to be used by the legacy biased branch: the one restricted to values close to zero and to the bounds
 *
 * The first range, the one close to the target, owns two thirds of the selectors, the others equally share the last
 * third: same probabilities as the historical draw of an integer between -2 * (numRanges - 1) and numRanges - 2.
 *
 * @param selector - Selector of mode, uniform in the range 0 (included) to 1 (excluded)
 * @param numRanges - Number of ranges produced by {@link biasNumericRange}, at least one
 * @returns The index of the range to be used
 */
export function legacyRangeIndex(selector: number, numRanges: number): number {
  const closeToTargetLimit = 2 / 3;
  if (numRanges === 1 || selector < closeToTargetLimit) {
    return 0;
  }
  return 1 + subChoice(selector, closeToTargetLimit, 1, numRanges - 1);
}

/**
 * Buckets of the magnitudes are sorted by number of bits and alternate between the two sides of the target:
 * the sub-choices derived from evenly spread selectors both cover all the magnitudes and the two sides
 *
 * @returns The number of bits for the distance to the target, as a negative value when below the target
 */
function signedBitsForBucket(bucket: number, positiveBuckets: number, negativeBuckets: number): number {
  const sharedBuckets = positiveBuckets < negativeBuckets ? positiveBuckets : negativeBuckets;
  if (bucket < 2 * sharedBuckets) {
    const bits = (bucket >> 1) + 2;
    return (bucket & 1) === 0 ? bits : -bits;
  }
  const bits = bucket - sharedBuckets + 2;
  return positiveBuckets > negativeBuckets ? bits : -bits;
}

/** Kinds of mode returned by {@link locateMode} */
const LocatedBoundary = 0;
const LocatedMagnitude = 1;
const LocatedRange = 2;

/**
 * Locate the mode owning the selector, the selector being beyond the exact values
 * @returns The kind of the mode (LocatedBoundary, LocatedMagnitude, LocatedRange) and the index of its entry in
 * the layout, as kind + 4 * index
 */
function locateMode(layout: readonly number[], numFamilies: number, selector: number): number {
  const magnitudeIndex = LayoutBoundaries + 3 * numFamilies;
  for (let index = LayoutBoundaries; index !== magnitudeIndex; index += 3) {
    if (selector < layout[index]) {
      return LocatedBoundary + 4 * index;
    }
  }
  if (selector < layout[magnitudeIndex]) {
    return LocatedMagnitude + 4 * magnitudeIndex;
  }
  const firstRangeIndex = magnitudeIndex + 3;
  const lastRangeIndex = firstRangeIndex + 4;
  let index = firstRangeIndex;
  while (index !== lastRangeIndex && selector >= layout[index]) {
    index += 2;
  }
  return LocatedRange + 4 * index;
}

/**
 * Sub-choice of a boundary or magnitude mode owning the selector
 */
function subChoiceOf(layout: readonly number[], index: number, count: number, selector: number): number {
  return subChoice(
    selector,
    index === LayoutBoundaries ? layout[LayoutStart] : layout[index - 3],
    layout[index],
    count,
  );
}

/**
 * Generate an integer for the biased branch, for a selector beyond the ones of the exact values
 *
 * @param biasedModes - Other modes of the biased branch
 * @param selector - Selector of mode, uniform in the range 0 (included) to 1 (excluded)
 * @param mrng - Random number generator
 */
export function generateBiasedInteger(biasedModes: BiasedIntegerModes, selector: number, mrng: Random): number {
  const located = locateMode(biasedModes, NumberBoundaries.length, selector);
  const index = located >> 2;
  switch (located & 3) {
    case LocatedBoundary: {
      const family = NumberBoundaries[(index - LayoutBoundaries) / 3];
      return family[biasedModes[index + 1] + subChoiceOf(biasedModes, index, biasedModes[index + 2], selector)];
    }
    case LocatedMagnitude: {
      const positiveBuckets = biasedModes[index + 1];
      const negativeBuckets = biasedModes[index + 2];
      const bucket = subChoiceOf(biasedModes, index, positiveBuckets + negativeBuckets, selector);
      const signedBits = signedBitsForBucket(bucket, positiveBuckets, negativeBuckets);
      const bits = signedBits > 0 ? signedBits : -signedBits;
      const smallest = powerOfTwo(bits - 1);
      const span = biasedModes[IntegerValues + (signedBits > 0 ? ValuePositiveSpan : ValueNegativeSpan)];
      const distance = mrng.nextInt(smallest, Math.min(2 * smallest - 1, span));
      const target = biasedModes[IntegerValues + ValueTarget];
      return signedBits > 0 ? target + distance : target - distance;
    }
    default: {
      const valueIndex = IntegerValues + biasedModes[index + 1];
      return mrng.nextInt(biasedModes[valueIndex], biasedModes[valueIndex + 1]);
    }
  }
}

/**
 * Generate a bigint for the biased branch, for a selector beyond the ones of the exact values
 *
 * @param biasedModes - Other modes of the biased branch
 * @param selector - Selector of mode, uniform in the range 0 (included) to 1 (excluded)
 * @param mrng - Random number generator
 */
export function generateBiasedBigInt(biasedModes: BiasedBigIntModes, selector: number, mrng: Random): bigint {
  const { layout, values } = biasedModes;
  const located = locateMode(layout, BigIntBoundaries.length, selector);
  const index = located >> 2;
  switch (located & 3) {
    case LocatedBoundary: {
      const family = BigIntBoundaries[(index - LayoutBoundaries) / 3];
      return family[layout[index + 1] + subChoiceOf(layout, index, layout[index + 2], selector)];
    }
    case LocatedMagnitude: {
      const positiveBuckets = layout[index + 1];
      const negativeBuckets = layout[index + 2];
      const bucket = subChoiceOf(layout, index, positiveBuckets + negativeBuckets, selector);
      const signedBits = signedBitsForBucket(bucket, positiveBuckets, negativeBuckets);
      const smallest = 1n << BigInt((signedBits > 0 ? signedBits : -signedBits) - 1);
      const largestForBits = (smallest << 1n) - 1n;
      const span = values[signedBits > 0 ? ValuePositiveSpan : ValueNegativeSpan];
      const distance = mrng.nextBigInt(smallest, largestForBits < span ? largestForBits : span);
      return signedBits > 0 ? values[ValueTarget] + distance : values[ValueTarget] - distance;
    }
    default: {
      // The ranges are the ones of biasNumericRange, in the same order
      const range = biasNumericRange(values[ValueBigIntMin], values[ValueBigIntMax], bigIntLogLike)[
        (layout[index + 1] - ValueRanges) / 2
      ];
      return mrng.nextBigInt(range.min, range.max);
    }
  }
}
