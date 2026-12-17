import type { Arbitrary } from '../../../check/arbitrary/definition/Arbitrary.js';
import type { Value } from '../../../check/arbitrary/definition/Value.js';

/**
 * Handle on a numeric-like value: an integer, a bigint or any value mapped from them (dates, chars, floating point
 * numbers through their index...). It lets containers move several of their items towards their shrink targets
 * by the same amount, as needed by values linked together (eg.: when `b - a` has to stay small).
 * @internal
 */
export type NumericHandle<T> = {
  /** Distance between the value and the shrink target of its arbitrary, `0n` when the value is the target */
  readonly distance: bigint;
  /** Value, along with its context, after a move of `delta` towards the target, with `0n < delta <= distance` */
  move(delta: bigint): Value<T>;
};

/**
 * Internal methods of the arbitraries able to provide numeric handles
 */
type NumericHandleProvider<T> = {
  /** Handle on the value, undefined if it cannot be moved (eg.: the arbitrary could not have produced it) */
  numericHandle(value: T, context: unknown): NumericHandle<T> | undefined;
  /** Only for arbitraries wrapping another one: can the wrapped one provide numeric handles? */
  canHaveNumericHandle?(): boolean;
};

/**
 * Check whether or not an arbitrary may provide numeric handles for its values
 * @internal
 */
export function hasNumericHandle(arb: Arbitrary<unknown>): boolean {
  const provider = arb as unknown as Partial<NumericHandleProvider<unknown>>;
  return (
    typeof provider.numericHandle === 'function' &&
    (typeof provider.canHaveNumericHandle !== 'function' || provider.canHaveNumericHandle())
  );
}

/**
 * Get the numeric handle of a value, along with its context, produced by an arbitrary
 * @returns The handle, or undefined if the arbitrary cannot provide one for this value
 * @internal
 */
export function getNumericHandle<T>(arb: Arbitrary<T>, value: T, context: unknown): NumericHandle<T> | undefined {
  const provider = arb as unknown as Partial<NumericHandleProvider<T>>;
  return typeof provider.numericHandle === 'function' ? provider.numericHandle(value, context) : undefined;
}
