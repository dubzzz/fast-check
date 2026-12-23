import { array, oneof } from 'fast-check';
import type { Arbitrary } from 'fast-check';

/**
 * For arrays being short most of the time
 *
 * Any length can be produced, but half of the arrays have the minimal length and most of the others are barely longer.
 * It makes simple graphemes the most likely ones while keeping the ability to build long ones.
 *
 * @param arb - Arbitrary used to generate the values inside the array
 * @param minLength - Lower bound for the length of the array (included)
 */
export function shortArray<T>(arb: Arbitrary<T>, minLength: number = 0): Arbitrary<T[]> {
  return oneof(
    { weight: 4, arbitrary: array(arb, { minLength, maxLength: minLength }) },
    { weight: 2, arbitrary: array(arb, { minLength, maxLength: minLength + 1 }) },
    { weight: 1, arbitrary: array(arb, { minLength, maxLength: minLength + 2 }) },
    { weight: 1, arbitrary: array(arb, { minLength }) },
  );
}
