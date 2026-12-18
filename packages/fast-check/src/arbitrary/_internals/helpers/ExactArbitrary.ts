import type { Arbitrary } from '../../../check/arbitrary/definition/Arbitrary.js';
import { ConstantArbitrary } from '../ConstantArbitrary.js';
import { FrequencyArbitrary } from '../FrequencyArbitrary.js';

/**
 * Arbitraries flagged as exact: their canShrinkWithoutContext only accepts values they can generate.
 *
 * It does not hold in general: a user-defined map may come with a lenient unmapper, for instance
 * `nat(9).map(String, Number)` accepts ' 1', '1.0' or '0x1' while it only generates '0' to '9'.
 */
const exactArbitraries = new WeakSet<Arbitrary<unknown>>();

/**
 * Flag an arbitrary as exact: canShrinkWithoutContext only accepts values it can generate
 * (or, for the internal units of stringMatching, only values matching the sub-pattern they stand for)
 */
export function markAsExact<T>(arb: Arbitrary<T>): Arbitrary<T> {
  exactArbitraries.add(arb);
  return arb;
}

/**
 * Is arb known to be exact? In other words, does `arb.canShrinkWithoutContext(v)` imply that arb can generate v?
 * Conservative: answers false whenever it cannot tell.
 */
export function isExact(arb: Arbitrary<unknown>): boolean {
  if (exactArbitraries.has(arb) || arb instanceof ConstantArbitrary) {
    return true;
  }
  if (arb instanceof FrequencyArbitrary && arb.constraints.maxDepth === Number.POSITIVE_INFINITY) {
    // Accepted by one of the arbitraries having a non-zero weight: exact when all of them are
    for (const warb of arb.warbs) {
      if (warb.weight !== 0 && !isExact(warb.arbitrary)) {
        return false;
      }
    }
    return true;
  }
  return false;
}
