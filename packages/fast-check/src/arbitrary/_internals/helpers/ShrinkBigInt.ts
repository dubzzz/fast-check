import { Value } from '../../../check/arbitrary/definition/Value.js';

/**
 * Halve towards zero
 */
function halveBigInt(n: bigint): bigint {
  return n / 2n;
}

/**
 * Compute shrunk values to move from current to target
 */
export function shrinkBigInt(current: bigint, target: bigint, tryTargetAsap: boolean): IteratorObject<Value<bigint>> {
  const realGap = current - target;
  function* shrinkDecr(): IteratorObject<Value<bigint>> {
    let previous: bigint | undefined = tryTargetAsap ? undefined : target;
    const gap = tryTargetAsap ? realGap : halveBigInt(realGap);
    for (let toremove = gap; toremove > 0; toremove = halveBigInt(toremove)) {
      const next = current - toremove;
      yield new Value(next, previous); // previous indicates the last passing value
      previous = next;
    }
    return undefined;
  }
  function* shrinkIncr(): IteratorObject<Value<bigint>> {
    let previous: bigint | undefined = tryTargetAsap ? undefined : target;
    const gap = tryTargetAsap ? realGap : halveBigInt(realGap);
    for (let toremove = gap; toremove < 0; toremove = halveBigInt(toremove)) {
      const next = current - toremove;
      yield new Value(next, previous); // previous indicates the last passing value
      previous = next;
    }
    return undefined;
  }
  return realGap > 0 ? shrinkDecr() : shrinkIncr();
}

/**
 * Below this gap between the bit lengths of the distances to target of current and of the closest value known not to fail,
 * we bisect on the value (same as for integers, see ShrinkInteger.ts)
 */
const MagnitudeMinBitsGap = 6;

/**
 * Number of bits needed to write n, for any non-negative n
 */
function bitLength(n: bigint): number {
  return n === 0n ? 0 : n.toString(2).length;
}

/**
 * Compute shrunk values to move from current to target, bisecting on the magnitude of the distance to target first
 * (see shrinkIntegerMagnitudeFirst in ShrinkInteger.ts for the details)
 *
 * @param current - The value to shrink
 * @param target - The value we want to reach in the best case
 * @param closestPassing - The closest value to current known not to fail, if any (between target included and current excluded)
 */
export function shrinkBigIntMagnitudeFirst(
  current: bigint,
  target: bigint,
  closestPassing: bigint | undefined,
): IteratorObject<Value<bigint>> {
  const realGap = current - target;
  const sign = realGap > 0n ? 1n : -1n;
  const passingGap = closestPassing !== undefined ? closestPassing - target : 0n;
  if (sign * passingGap < 0n || sign * passingGap >= sign * realGap) {
    // Nothing to shrink or context not lying between target and current
    return closestPassing !== undefined
      ? shrinkBigInt(current, closestPassing, false)
      : shrinkBigInt(current, target, true);
  }
  const distance = sign * realGap;
  const distanceBits = bitLength(distance);
  function* shrinkMagnitudeThenValue(): IteratorObject<Value<bigint>> {
    let passing = closestPassing;
    let passingBits = bitLength(sign * passingGap);
    if (passing === undefined) {
      yield new Value(target, undefined);
      passing = target;
    }
    while (distanceBits - passingBits >= MagnitudeMinBitsGap) {
      // Keeping nextBits bits, with passingBits < nextBits < distanceBits, gives a value strictly between passing and current
      const nextBits = Math.floor((distanceBits + passingBits) / 2);
      const next = target + sign * (distance >> BigInt(distanceBits - nextBits));
      yield new Value(next, passing); // passing indicates the last passing value
      passing = next;
      passingBits = nextBits;
    }
    yield* shrinkBigInt(current, passing, false);
    return undefined;
  }
  return shrinkMagnitudeThenValue();
}
