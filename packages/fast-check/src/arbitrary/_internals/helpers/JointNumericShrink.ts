import type { Value } from '../../../check/arbitrary/definition/Value.js';
import { nil } from '../../../utils/iterator.js';
import type { NumericHandle } from './NumericHandle.js';
import { shrinkBigInt } from './ShrinkBigInt.js';

/**
 * Values moved together by a joint shrink and the context needed to resume the search of the common move from them
 */
type JointMove = { moved: Value<unknown>[]; context: unknown };

/**
 * Shrink several numeric values together by moving each of them towards its own target by the same amount:
 * their differences are kept when they move in the same direction, their sums otherwise.
 *
 * The common amount is searched as any integer would be (see shrinkBigInt): biggest move first, then bisection.
 * Every move strictly reduces the distance to target of every value, so that the shrink terminates.
 *
 * @param handles - Handles on the values to be moved together
 * @param context - Context returned with a previous joint move of the same values, or undefined to start a new search
 * @internal
 */
export function jointNumericShrink(handles: NumericHandle<unknown>[], context: unknown): IteratorObject<JointMove> {
  let common = handles.length !== 0 ? handles[0].distance : 0n;
  for (const handle of handles) {
    if (handle.distance < common) {
      common = handle.distance;
    }
  }
  if (common <= 0n) {
    return nil;
  }
  // The context is the closest to zero remaining distance known not to fail (see shrinkBigInt)
  const remainings =
    typeof context === 'bigint' && context >= 0n && context < common
      ? shrinkBigInt(common, context, false)
      : shrinkBigInt(common, 0n, true);
  return remainings.map((remaining) => {
    const delta = common - remaining.value;
    return { moved: handles.map((handle) => handle.move(delta)), context: remaining.context };
  });
}
