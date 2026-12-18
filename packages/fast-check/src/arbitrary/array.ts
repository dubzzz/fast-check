import type { Arbitrary } from '../check/arbitrary/definition/Arbitrary.js';
import { ArrayArbitrary } from './_internals/ArrayArbitrary.js';
import type { SizeForArbitrary } from './_internals/helpers/MaxLengthFromMinLength.js';
import {
  MaxLengthUpperBound,
  depthBiasFromSizeForArbitrary,
  maxGeneratedLengthFromSizeForArbitrary,
} from './_internals/helpers/MaxLengthFromMinLength.js';
import type { DepthIdentifier } from './_internals/helpers/DepthContext.js';

/**
 * Constraints to be applied on {@link array}
 * @since 2.4.0
 */
export interface ArrayConstraints {
  /**
   * Lower bound of the generated array size
   * @defaultValue 0
   * @since 2.4.0
   */
  minLength?: number;
  /**
   * Upper bound of the generated array size
   * @defaultValue 0x7fffffff — _defaulting seen as "max non specified" when `defaultSizeToMaxWhenMaxSpecified=true`_
   * @since 2.4.0
   */
  maxLength?: number;
  /**
   * Define how large the generated values should be (at max)
   *
   * When used in conjonction with `maxLength`, `size` will be used to define
   * the upper bound of the generated array size while `maxLength` will be used
   * to define and document the general maximal length allowed for this case.
   *
   * @since 2.22.0
   */
  size?: SizeForArbitrary;
  /**
   * When receiving a depth identifier, the arbitrary will impact the depth
   * attached to it to avoid going too deep if it already generated lots of items.
   *
   * In other words, if the number of generated values within the collection is large
   * then the generated items will tend to be less deep to avoid creating structures a lot
   * larger than expected.
   *
   * The deeper the structure is, the more chances the arbitrary will have to generate
   * an array having the minimal accepted length.
   *
   * @since 2.25.0
   */
  depthIdentifier?: DepthIdentifier | string;
}

/**
 * Extra but internal constraints that can be passed to array.
 * This extra set is made of constraints mostly targets experimental and internal features not yet mature to be exposed.
 */
export interface ArrayConstraintsInternal<T> extends ArrayConstraints {
  /**
   * Extra user-definable and hardcoded values.
   * Each entry in the array could be used to build the final generated value outputed by the arbitrary of array on generate.
   * Each entry must have at least one element of type T into it.
   * Each T must be a value acceptable for the arbitrary passed to the array.
   */
  experimentalCustomSlices?: T[][];
  /**
   * Only forward the bias to the items when the length is biased too.
   * By default, items receive the bias whatever the length: an item is then biased with the same probability as any
   * other value. Arbitraries whose items are characters set it, biased characters would make strings less diverse.
   */
  experimentalItemsBiasedWithLengthOnly?: boolean;
}

/**
 * For arrays of values coming from `arb`
 *
 * @param arb - Arbitrary used to generate the values inside the array
 * @param constraints - Constraints to apply when building instances (since 2.4.0)
 *
 * @since 0.0.1
 */
export function array<T>(arb: Arbitrary<T>, constraints: Readonly<ArrayConstraints> = {}): Arbitrary<T[]> {
  const size = constraints.size;
  const minLength = constraints.minLength || 0;
  const maxLengthOrUnset = constraints.maxLength;
  const depthIdentifier = constraints.depthIdentifier;
  const maxLength = maxLengthOrUnset !== undefined ? maxLengthOrUnset : MaxLengthUpperBound;
  const specifiedMaxLength = maxLengthOrUnset !== undefined;
  const maxGeneratedLength = maxGeneratedLengthFromSizeForArbitrary(size, minLength, maxLength, specifiedMaxLength);
  const depthBias = depthBiasFromSizeForArbitrary(size, specifiedMaxLength);
  const customSlices = (constraints as Readonly<ArrayConstraintsInternal<T>>).experimentalCustomSlices || [];
  const itemsBiasedWithLengthOnly =
    (constraints as Readonly<ArrayConstraintsInternal<T>>).experimentalItemsBiasedWithLengthOnly === true;
  return new ArrayArbitrary<T>(
    arb,
    minLength,
    maxGeneratedLength,
    maxLength,
    depthIdentifier,
    depthBias,
    undefined,
    customSlices,
    itemsBiasedWithLengthOnly,
  );
}
