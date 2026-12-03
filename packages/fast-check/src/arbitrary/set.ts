import type { Arbitrary } from '../check/arbitrary/definition/Arbitrary.js';
import { uniqueArrayFromSetBuilder } from './uniqueArray.js';
import type { Value } from '../check/arbitrary/definition/Value.js';
import { SameValueZeroSet } from './_internals/helpers/SameValueZeroSet.js';
import type { SizeForArbitrary } from './_internals/helpers/MaxLengthFromMinLength.js';
import type { DepthIdentifier } from './_internals/helpers/DepthContext.js';
import { arrayToSetMapper, arrayToSetUnmapper } from './_internals/mappers/ArrayToSet.js';

function setValueExtractor<T>(entry: Value<T>): T {
  return entry.value_;
}

function setSetBuilder<T>(): SameValueZeroSet<Value<T>, T> {
  return new SameValueZeroSet(setValueExtractor);
}

/**
 * Constraints to be applied on {@link set}
 * @remarks Since 4.4.0
 * @public
 */
export type SetConstraints = {
  /**
   * Lower bound of the generated set size
   * @defaultValue 0
   * @remarks Since 4.4.0
   */
  minLength?: number;
  /**
   * Upper bound of the generated set size
   * @defaultValue 0x7fffffff — _defaulting seen as "max non specified" when `defaultSizeToMaxWhenMaxSpecified=true`_
   * @remarks Since 4.4.0
   */
  maxLength?: number;
  /**
   * Define how large the generated values should be (at max)
   * @remarks Since 4.4.0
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
   * a set having the minimal accepted length.
   *
   * @remarks Since 4.4.0
   */
  depthIdentifier?: DepthIdentifier | string;
};

/**
 * For sets of values coming from `arb`
 *
 * All the values in the set are unique. Comparison of values relies on `SameValueZero`
 * which is the same comparison algorithm used by `Set`.
 *
 * @param arb - Arbitrary used to generate the values inside the set
 * @param constraints - Constraints to apply when building instances
 *
 * @remarks Since 4.4.0
 * @public
 */
export function set<T>(arb: Arbitrary<T>, constraints: Readonly<SetConstraints> = {}): Arbitrary<Set<T>> {
  return uniqueArrayFromSetBuilder<T>(arb, setSetBuilder, {
    minLength: constraints.minLength,
    maxLength: constraints.maxLength,
    size: constraints.size,
    depthIdentifier: constraints.depthIdentifier,
  }).map(arrayToSetMapper, arrayToSetUnmapper);
}
