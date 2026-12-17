import type { Arbitrary } from '../check/arbitrary/definition/Arbitrary.js';
import { IntegerArbitrary } from './_internals/IntegerArbitrary.js';

/**
 * Constraints to be applied on {@link integer}
 * @since 2.6.0
 */
export interface IntegerConstraints {
  /**
   * Lower bound for the generated integers (included)
   * @defaultValue -0x80000000
   * @since 2.6.0
   */
  min?: number;
  /**
   * Upper bound for the generated integers (included)
   * @defaultValue 0x7fffffff
   * @since 2.6.0
   */
  max?: number;
}

/**
 * Extra but internal constraints that can be passed to integer
 */
export interface IntegerConstraintsInternal extends IntegerConstraints {
  /**
   * Shrink by bisecting on the value only, even in large ranges.
   * For integers whose magnitude says nothing about how simple the value they encode is (eg.: indexes of floats).
   */
  noMagnitudeFirstShrink?: boolean;
}

/**
 * Build fully set IntegerConstraints from a partial data
 */
function buildCompleteIntegerConstraints(constraints: Readonly<IntegerConstraints>): Required<IntegerConstraints> {
  const min = constraints.min !== undefined ? constraints.min : -0x80000000;
  const max = constraints.max !== undefined ? constraints.max : 0x7fffffff;
  return { min, max };
}

/**
 * For integers between min (included) and max (included)
 *
 * @param constraints - Constraints to apply when building instances (since 2.6.0)
 *
 * @since 0.0.1
 */
export function integer(constraints: Readonly<IntegerConstraints> = {}): Arbitrary<number> {
  const fullConstraints = buildCompleteIntegerConstraints(constraints);
  if (fullConstraints.min > fullConstraints.max) {
    throw new Error('fc.integer maximum value should be equal or greater than the minimum one');
  }
  if (!Number.isInteger(fullConstraints.min)) {
    throw new Error('fc.integer minimum value should be an integer');
  }
  if (!Number.isInteger(fullConstraints.max)) {
    throw new Error('fc.integer maximum value should be an integer');
  }
  const noMagnitudeFirstShrink = (constraints as Readonly<IntegerConstraintsInternal>).noMagnitudeFirstShrink === true;
  return new IntegerArbitrary(fullConstraints.min, fullConstraints.max, noMagnitudeFirstShrink);
}
