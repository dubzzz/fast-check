import type { Arbitrary } from '../../../check/arbitrary/definition/Arbitrary.js';
import { BigIntArbitrary } from '../BigIntArbitrary.js';
import { IntegerArbitrary } from '../IntegerArbitrary.js';

/**
 * Build an arbitrary producing integers between min (included) and max (included) not to be used as quantities
 * but as indexes selecting one symbol among an ordered set of symbols: a character, a constant, a 32-bit float...
 *
 * Exact bounds, magnitudes or representation boundaries of such indexes mean nothing for the selected symbols.
 * As a consequence the bias of the arbitrary sticks to the legacy one: values close to the bounds of the range.
 */
export function buildIndexArbitrary(min: number, max: number): Arbitrary<number> {
  if (!Number.isInteger(min) || !Number.isInteger(max) || min > max) {
    throw new Error('Indexes must be taken from a non-empty range of integers');
  }
  return new IntegerArbitrary(min, max, true);
}

/**
 * Build an arbitrary producing bigints between min (included) and max (included) not to be used as quantities
 * but as indexes selecting one symbol among an ordered set of symbols: a 64-bit float...
 *
 * Exact bounds, magnitudes or representation boundaries of such indexes mean nothing for the selected symbols.
 * As a consequence the bias of the arbitrary sticks to the legacy one: values close to the bounds of the range.
 */
export function buildBigIntIndexArbitrary(min: bigint, max: bigint): Arbitrary<bigint> {
  if (min > max) {
    throw new Error('Indexes must be taken from a non-empty range of bigints');
  }
  return new BigIntArbitrary(min, max, true);
}
