import { Arbitrary } from '../../../check/arbitrary/definition/Arbitrary.js';
import { LazyArbitrary } from '../LazyArbitrary.js';

/** Maximal number of pairs of arbitraries being compared, arbitraries are considered as having the same shape past it */
const MaxComparedPairs = 32;
/** Number of pairs of arbitraries being compared by the cheap version of the check */
const MaxComparedPairsForCheapCheck = 4;

/**
 * Arbitraries built on top of other arbitraries expose them, by convention, as `arb` (map, filter, chain, array,
 * noBias, noShrink, clone, limitShrink...), `arbs` (tuple, hence record) or `warbs[i].arbitrary` (oneof, option,
 * frequency...). The convention is checked for each of them by the tests of this helper.
 */
type WrappingArbitrary = { arb?: unknown; arbs?: unknown; warbs?: unknown };

/**
 * Follow the indirections of the lazy arbitraries of letrec (their `underlying` arbitrary).
 * Following them makes `tie('a')` and the arbitrary defined for `a` indistinguishable.
 */
function resolveLazy(arb: Arbitrary<unknown>): Arbitrary<unknown> {
  let current = arb;
  for (let step = 0; step !== MaxComparedPairs && current instanceof LazyArbitrary; ++step) {
    const underlying: Arbitrary<unknown> | null = current.underlying;
    if (underlying === null) {
      return current;
    }
    current = underlying;
  }
  return current;
}

/**
 * Compare the shapes of two values being possibly arbitraries, depth-first
 * @returns The remaining budget of pairs to be compared, -1 if shapes are different
 */
function compareShapes(valueA: unknown, valueB: unknown, budget: number): number {
  if (!(valueA instanceof Arbitrary) || !(valueB instanceof Arbitrary)) {
    return valueA === valueB ? budget : -1;
  }
  const arbA = resolveLazy(valueA);
  const arbB = resolveLazy(valueB);
  if (arbA === arbB) {
    return budget; // same instance, nothing more to compare
  }
  if (Object.getPrototypeOf(arbA) !== Object.getPrototypeOf(arbB)) {
    return -1; // not relying on the same class
  }
  if (budget === 0) {
    return 0; // past the budget, we assume remaining pairs to have the same shape
  }
  let remaining = budget - 1;
  const { arb: wrappedA, arbs: arbsA, warbs: warbsA } = arbA as unknown as WrappingArbitrary;
  const { arb: wrappedB, arbs: arbsB, warbs: warbsB } = arbB as unknown as WrappingArbitrary;
  if (wrappedA instanceof Arbitrary || wrappedB instanceof Arbitrary) {
    remaining = compareShapes(wrappedA, wrappedB, remaining);
    if (remaining < 0) {
      return -1;
    }
  }
  if (Array.isArray(arbsA) || Array.isArray(arbsB)) {
    if (!Array.isArray(arbsA) || !Array.isArray(arbsB) || arbsA.length !== arbsB.length) {
      return -1;
    }
    for (let index = 0; index !== arbsA.length && remaining > 0; ++index) {
      remaining = compareShapes(arbsA[index], arbsB[index], remaining);
    }
  }
  if (Array.isArray(warbsA) || Array.isArray(warbsB)) {
    if (!Array.isArray(warbsA) || !Array.isArray(warbsB) || warbsA.length !== warbsB.length) {
      return -1;
    }
    for (let index = 0; index !== warbsA.length && remaining > 0; ++index) {
      const warbA: unknown = warbsA[index];
      const warbB: unknown = warbsB[index];
      remaining = compareShapes(
        typeof warbA === 'object' && warbA !== null ? (warbA as { arbitrary?: unknown }).arbitrary : undefined,
        typeof warbB === 'object' && warbB !== null ? (warbB as { arbitrary?: unknown }).arbitrary : undefined,
        remaining,
      );
    }
  }
  return remaining;
}

/**
 * Check if two arbitraries have the same shape: same class and, if they wrap other arbitraries, wrapped arbitraries
 * having the same shapes too (see WrappingArbitrary for the conventions being used). Lazy arbitraries of letrec
 * are replaced by the arbitrary they forward to.
 *
 * Arbitraries with the same shape and the same settings are expected to produce equal values when fed
 * with the same state of the random generator and the same bias.
 *
 * The check only reads the classes and the wrapped arbitraries: both are defined before the first generation.
 * It never looks at settings, closures, caches or internal states. So its answer never changes during the life
 * of the arbitraries but arbitraries not sharing the same settings (range, length...) are reported as having the same shape.
 * As a consequence, it can only be used to choose what to try, never to derive values legit for one arbitrary from the other one.
 *
 * @param arbA - First arbitrary
 * @param arbB - Second arbitrary
 */
export function haveSameShape(arbA: Arbitrary<unknown>, arbB: Arbitrary<unknown>): boolean {
  return compareShapes(arbA, arbB, MaxComparedPairs) >= 0;
}

/**
 * Cheap version of haveSameShape only comparing the first pairs of arbitraries (depth-first): two arbitraries having
 * the same shape always pass it, the reverse is not true.
 *
 * @param arbA - First arbitrary
 * @param arbB - Second arbitrary
 */
export function mayHaveSameShape(arbA: Arbitrary<unknown>, arbB: Arbitrary<unknown>): boolean {
  return compareShapes(arbA, arbB, MaxComparedPairsForCheapCheck) >= 0;
}
