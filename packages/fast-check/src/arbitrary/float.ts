import { integer } from './integer.js';
import type { Arbitrary } from '../check/arbitrary/definition/Arbitrary.js';
import { floatToIndex, indexToFloat, MAX_VALUE_32 } from './_internals/helpers/FloatHelpers.js';
import {
  floatOnlyMapper,
  floatOnlyUnmapper,
  refineConstraintsForFloatOnly,
} from './_internals/helpers/FloatOnlyHelpers.js';
import { assertUnmappable } from './_internals/helpers/SharedUnmapperError.js';
import { floatFormat, FloatingPointModeArbitrary } from './_internals/helpers/FloatingPointModes.js';

/**
 * Constraints to be applied on {@link float}
 * @since 2.6.0
 */
export interface FloatConstraints {
  /**
   * Lower bound for the generated 32-bit floats (included)
   * @defaultValue Number.NEGATIVE_INFINITY, -3.4028234663852886e+38 when noDefaultInfinity is true
   * @since 2.6.0
   */
  min?: number;
  /**
   * Should the lower bound (aka min) be excluded?
   * Note: Excluding min=Number.NEGATIVE_INFINITY would result into having min set to -3.4028234663852886e+38.
   * @defaultValue false
   * @since 3.12.0
   */
  minExcluded?: boolean;
  /**
   * Upper bound for the generated 32-bit floats (included)
   * @defaultValue Number.POSITIVE_INFINITY, 3.4028234663852886e+38 when noDefaultInfinity is true
   * @since 2.6.0 (upper bound included since 2.8.0 with `next: true` and since 3.0.0 by default)
   */
  max?: number;
  /**
   * Should the upper bound (aka max) be excluded?
   * Note: Excluding max=Number.POSITIVE_INFINITY would result into having max set to 3.4028234663852886e+38.
   * @defaultValue false
   * @since 3.12.0
   */
  maxExcluded?: boolean;
  /**
   * By default, lower and upper bounds are -infinity and +infinity.
   * By setting noDefaultInfinity to true, you move those defaults to minimal and maximal finite values.
   * @defaultValue false
   * @since 2.8.0
   */
  noDefaultInfinity?: boolean;
  /**
   * When set to true, no more Number.NaN can be generated.
   * @defaultValue false
   * @since 2.8.0
   */
  noNaN?: boolean;
  /**
   * When set to true, Number.isInteger(value) will be false for any generated value.
   * Note: -infinity and +infinity, or NaN can stil be generated except if you rejected them via another constraint.
   * @defaultValue false
   * @since 3.18.0
   */
  noInteger?: boolean;
}

/** Same as {@link floatToIndex} except it throws if f is NaN or not representable as a 32-bit float */
function safeFloatToIndex(f: number, constraintsLabel: keyof FloatConstraints) {
  const conversionTrick = 'you can convert any double to a 32-bit float by using `Math.fround(myDouble)`';
  const errorMessage = 'fc.float constraints.' + constraintsLabel + ' must be a 32-bit float - ' + conversionTrick;
  if (Number.isNaN(f) || Math.fround(f) !== f) {
    // Number.NaN does not have any associated index in the current implementation
    // If the value isn't the same after fround(), it can't be represented as a 32-bit float
    throw new Error(errorMessage);
  }
  return floatToIndex(f);
}

function unmapperFloatToIndex(value: unknown): number {
  assertUnmappable(typeof value === 'number');
  return floatToIndex(value);
}

function numberIsNotInteger(value: number): boolean {
  return !Number.isInteger(value);
}

function identity(value: number): number {
  return value;
}

function floatOnlyIndexToFloat(index: number): number {
  return floatOnlyMapper(indexToFloat(index));
}

function floatAt(index: number, offset: number): number {
  return indexToFloat(index + offset);
}

function floatOnlyAt(index: number, offset: number): number {
  return floatOnlyIndexToFloat(index + offset);
}

function indexedFloat(minIndex: number, maxIndex: number, noNaN: boolean): Arbitrary<number> {
  if (noNaN) {
    return integer({ min: minIndex, max: maxIndex }).map(indexToFloat, unmapperFloatToIndex);
  }
  // In case maxIndex > 0 or in other words max > 0,
  //   values will be [min, ..., +0, ..., max, NaN]
  //               or [min, ..., max, NaN] if min > +0
  // Otherwise,
  //   values will be [NaN, min, ..., max] with max <= +0
  const minIndexWithNaN = maxIndex > 0 ? minIndex : minIndex - 1;
  const maxIndexWithNaN = maxIndex > 0 ? maxIndex + 1 : maxIndex;
  return integer({ min: minIndexWithNaN, max: maxIndexWithNaN }).map(
    (index) => {
      if (index > maxIndex || index < minIndex) return Number.NaN;
      else return indexToFloat(index);
    },
    (value) => {
      assertUnmappable(typeof value === 'number');
      if (Number.isNaN(value)) return maxIndex !== maxIndexWithNaN ? maxIndexWithNaN : minIndexWithNaN;
      return floatToIndex(value);
    },
  );
}

/**
 * Arbitrary of indexes mapped to the values of the requesting arbitrary
 * @param arb - Arbitrary of floats requesting it
 */
function indexedFloatValues(arb: FloatingPointModeArbitrary<number>): Arbitrary<number> {
  const indexedArb = indexedFloat(arb.minIndex, arb.maxIndex, !arb.withNaN);
  // When integers are not allowed, constraints have been refined so that:
  // the values next to the bounds stand for the infinities and integer values get filtered out later
  return arb.noInteger ? indexedArb.map(floatOnlyMapper, floatOnlyUnmapper) : indexedArb;
}

function anyFloat(constraints: Readonly<Omit<FloatConstraints, 'noInteger'>>, noInteger: boolean): Arbitrary<number> {
  const {
    noDefaultInfinity = false,
    noNaN = false,
    minExcluded = false,
    maxExcluded = false,
    min = noDefaultInfinity ? -MAX_VALUE_32 : Number.NEGATIVE_INFINITY,
    max = noDefaultInfinity ? MAX_VALUE_32 : Number.POSITIVE_INFINITY,
  } = constraints;
  const minIndexRaw = safeFloatToIndex(min, 'min');
  const minIndex = minExcluded ? minIndexRaw + 1 : minIndexRaw;
  const maxIndexRaw = safeFloatToIndex(max, 'max');
  const maxIndex = maxExcluded ? maxIndexRaw - 1 : maxIndexRaw;
  if (minIndex > maxIndex) {
    // Comparing min and max might be problematic in case min=+0 and max=-0
    // For that reason, we prefer to compare computed index to be safer
    throw new Error('fc.float constraints.min must be smaller or equal to constraints.max');
  }
  // Bounds are only converted back from their indexes when excluded (min and max are the bounds otherwise)
  const toFloat = noInteger ? floatOnlyIndexToFloat : indexToFloat;
  const toValue = noInteger ? floatOnlyMapper : identity;
  return new FloatingPointModeArbitrary(
    indexedFloatValues,
    floatFormat,
    minExcluded ? toFloat(minIndex) : toValue(min),
    maxExcluded ? toFloat(maxIndex) : toValue(max),
    !noNaN,
    noInteger,
    minIndex,
    maxIndex,
    noInteger ? floatOnlyAt : floatAt,
  );
}

/**
 * For 32-bit floating point numbers:
 * - sign: 1 bit
 * - significand: 23 bits
 * - exponent: 8 bits
 *
 * The smallest non-zero value (in absolute value) that can be represented by such float is: 2 ** -126 * 2 ** -23.
 * And the largest one is: 2 ** 127 * (1 + (2 ** 23 - 1) / 2 ** 23).
 *
 * @param constraints - Constraints to apply when building instances (since 2.6.0)
 *
 * @since 0.0.6
 */
export function float(constraints: Readonly<FloatConstraints> = {}): Arbitrary<number> {
  if (!constraints.noInteger) {
    return anyFloat(constraints, false);
  }
  return anyFloat(refineConstraintsForFloatOnly(constraints), true).filter(numberIsNotInteger);
}
