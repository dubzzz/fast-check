import type { Arbitrary } from '../check/arbitrary/definition/Arbitrary.js';
import { doubleToIndex, indexToDouble } from './_internals/helpers/DoubleHelpers.js';
import {
  doubleOnlyMapper,
  doubleOnlyUnmapper,
  refineConstraintsForDoubleOnly,
} from './_internals/helpers/DoubleOnlyHelpers.js';
import { bigInt } from './bigInt.js';
import { assertUnmappable } from './_internals/helpers/SharedUnmapperError.js';
import { doubleFormat, FloatingPointModeArbitrary } from './_internals/helpers/FloatingPointModes.js';

/**
 * Constraints to be applied on {@link double}
 * @since 2.6.0
 */
export interface DoubleConstraints {
  /**
   * Lower bound for the generated 64-bit floats (included, see minExcluded to exclude it)
   * @defaultValue Number.NEGATIVE_INFINITY, -1.7976931348623157e+308 when noDefaultInfinity is true
   * @since 2.6.0
   */
  min?: number;
  /**
   * Should the lower bound (aka min) be excluded?
   * Note: Excluding min=Number.NEGATIVE_INFINITY would result into having min set to -Number.MAX_VALUE.
   * @defaultValue false
   * @since 3.12.0
   */
  minExcluded?: boolean;
  /**
   * Upper bound for the generated 64-bit floats (included, see maxExcluded to exclude it)
   * @defaultValue Number.POSITIVE_INFINITY, 1.7976931348623157e+308 when noDefaultInfinity is true
   * @since 2.6.0 (upper bound included since 2.8.0 with `next: true` and since 3.0.0 by default)
   */
  max?: number;
  /**
   * Should the upper bound (aka max) be excluded?
   * Note: Excluding max=Number.POSITIVE_INFINITY would result into having max set to Number.MAX_VALUE.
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

/** Same as {@link doubleToIndex} except it throws in case of invalid double (NaN) */
function safeDoubleToIndex(d: number, constraintsLabel: keyof DoubleConstraints): bigint {
  if (Number.isNaN(d)) {
    // Number.NaN does not have any associated index in the current implementation
    throw new Error('fc.double constraints.' + constraintsLabel + ' must be a 64-bit float');
  }
  return doubleToIndex(d);
}

function unmapperDoubleToIndex(value: unknown): bigint {
  assertUnmappable(typeof value === 'number');
  return doubleToIndex(value);
}

function numberIsNotInteger(value: number): boolean {
  return !Number.isInteger(value);
}

function identity(value: number): number {
  return value;
}

function doubleOnlyIndexToDouble(index: bigint): number {
  return doubleOnlyMapper(indexToDouble(index));
}

function doubleAt(index: bigint, offset: number): number {
  return indexToDouble(index + BigInt(offset));
}

function doubleOnlyAt(index: bigint, offset: number): number {
  return doubleOnlyIndexToDouble(index + BigInt(offset));
}

function indexedDouble(minIndex: bigint, maxIndex: bigint, noNaN: boolean): Arbitrary<number> {
  if (noNaN) {
    return bigInt({ min: minIndex, max: maxIndex }).map(indexToDouble, unmapperDoubleToIndex);
  }
  // In case maxIndex > 0 or in other words max > 0,
  //   values will be [min, ..., +0, ..., max, NaN]
  //               or [min, ..., max, NaN] if min > +0
  // Otherwise,
  //   values will be [NaN, min, ..., max] with max <= +0
  const positiveMaxIdx = maxIndex > 0n;
  const minIndexWithNaN = positiveMaxIdx ? minIndex : minIndex - 1n;
  const maxIndexWithNaN = positiveMaxIdx ? maxIndex + 1n : maxIndex;
  return bigInt({ min: minIndexWithNaN, max: maxIndexWithNaN }).map(
    (index) => {
      if (maxIndex < index || index < minIndex) return Number.NaN;
      else return indexToDouble(index);
    },
    (value) => {
      assertUnmappable(typeof value === 'number');
      if (Number.isNaN(value)) return maxIndex !== maxIndexWithNaN ? maxIndexWithNaN : minIndexWithNaN;
      return doubleToIndex(value);
    },
  );
}

/**
 * Arbitrary of indexes mapped to the values of the requesting arbitrary
 * @param arb - Arbitrary of doubles requesting it
 */
function indexedDoubleValues(arb: FloatingPointModeArbitrary<bigint>): Arbitrary<number> {
  const indexedArb = indexedDouble(arb.minIndex, arb.maxIndex, !arb.withNaN);
  // When integers are not allowed, constraints have been refined so that:
  // the values next to the bounds stand for the infinities and integer values get filtered out later
  return arb.noInteger ? indexedArb.map(doubleOnlyMapper, doubleOnlyUnmapper) : indexedArb;
}

function anyDouble(constraints: Readonly<Omit<DoubleConstraints, 'noInteger'>>, noInteger: boolean): Arbitrary<number> {
  const {
    noDefaultInfinity = false,
    noNaN = false,
    minExcluded = false,
    maxExcluded = false,
    min = noDefaultInfinity ? -Number.MAX_VALUE : Number.NEGATIVE_INFINITY,
    max = noDefaultInfinity ? Number.MAX_VALUE : Number.POSITIVE_INFINITY,
  } = constraints;
  const minIndexRaw = safeDoubleToIndex(min, 'min');
  const minIndex = minExcluded ? minIndexRaw + 1n : minIndexRaw;
  const maxIndexRaw = safeDoubleToIndex(max, 'max');
  const maxIndex = maxExcluded ? maxIndexRaw - 1n : maxIndexRaw;
  if (maxIndex < minIndex) {
    // In other words: minIndex > maxIndex
    // Comparing min and max might be problematic in case min=+0 and max=-0
    // For that reason, we prefer to compare computed index to be safer
    throw new Error('fc.double constraints.min must be smaller or equal to constraints.max');
  }
  // Bounds are only converted back from their indexes when excluded (min and max are the bounds otherwise)
  const toDouble = noInteger ? doubleOnlyIndexToDouble : indexToDouble;
  const toValue = noInteger ? doubleOnlyMapper : identity;
  return new FloatingPointModeArbitrary(
    indexedDoubleValues,
    doubleFormat,
    minExcluded ? toDouble(minIndex) : toValue(min),
    maxExcluded ? toDouble(maxIndex) : toValue(max),
    !noNaN,
    noInteger,
    minIndex,
    maxIndex,
    noInteger ? doubleOnlyAt : doubleAt,
  );
}

/**
 * For 64-bit floating point numbers:
 * - sign: 1 bit
 * - significand: 52 bits
 * - exponent: 11 bits
 *
 * @param constraints - Constraints to apply when building instances (since 2.6.0)
 *
 * @since 0.0.6
 */
export function double(constraints: Readonly<DoubleConstraints> = {}): Arbitrary<number> {
  if (!constraints.noInteger) {
    return anyDouble(constraints, false);
  }
  return anyDouble(refineConstraintsForDoubleOnly(constraints), true).filter(numberIsNotInteger);
}
