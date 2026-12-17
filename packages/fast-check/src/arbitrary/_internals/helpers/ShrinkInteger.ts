import { Value } from '../../../check/arbitrary/definition/Value.js';

function halvePosInteger(n: number): number {
  return Math.floor(n / 2);
}
function halveNegInteger(n: number): number {
  return Math.ceil(n / 2);
}

/**
 * Compute shrunk values to move from current to target
 */
export function shrinkInteger(current: number, target: number, tryTargetAsap: boolean): IteratorObject<Value<number>> {
  const realGap = current - target;
  function* shrinkDecr(): IteratorObject<Value<number>> {
    let previous: number | undefined = tryTargetAsap ? undefined : target;
    const gap = tryTargetAsap ? realGap : halvePosInteger(realGap);
    for (let toremove = gap; toremove > 0; toremove = halvePosInteger(toremove)) {
      // The check toremove === realGap ensures we will not face any overflow
      // for values like - current=4489181317763721 and target=-5692628479909134 - we overflow in realGap
      const next = toremove === realGap ? target : current - toremove;
      yield new Value(next, previous); // previous indicates the last passing value
      previous = next;
    }
    return undefined;
  }
  function* shrinkIncr(): IteratorObject<Value<number>> {
    let previous: number | undefined = tryTargetAsap ? undefined : target;
    const gap = tryTargetAsap ? realGap : halveNegInteger(realGap);
    for (let toremove = gap; toremove < 0; toremove = halveNegInteger(toremove)) {
      const next = toremove === realGap ? target : current - toremove;
      yield new Value(next, previous); // previous indicates the last passing value
      previous = next;
    }
    return undefined;
  }
  return realGap > 0 ? shrinkDecr() : shrinkIncr();
}

/**
 * Below this gap between the bit lengths of the distances to target of current and of the closest value known not to fail,
 * we bisect on the value: probing magnitudes there would cost more runs than it saves whenever the failing values are not small
 */
const MagnitudeMinBitsGap = 6;

/**
 * Number of bits needed to write n, for any non-negative safe integer n
 */
function bitLength(n: number): number {
  return n === 0 ? 0 : n.toString(2).length;
}

/**
 * Compute shrunk values to move from current to target, bisecting on the magnitude of the distance to target first
 *
 * The stream has the shape of the one of {@link shrinkInteger}: it starts with target when no value is known not to fail,
 * then each value lies strictly between the previous one and current and gets the previous one as context.
 * As long as the distances to target of current and of the closest value known not to fail differ by at least
 * {@link MagnitudeMinBitsGap} bits, the next value only keeps the highest bits of the distance of current: as many as
 * the average of both bit lengths. Then the stream goes on as the one of {@link shrinkInteger}.
 * When the distance of current has B bits and the one of the smallest failing value has k bits,
 * the latter is reached in about log2(B) + k runs instead of B.
 *
 * @param current - The value to shrink
 * @param target - The value we want to reach in the best case
 * @param closestPassing - The closest value to current known not to fail, if any (between target included and current excluded)
 */
export function shrinkIntegerMagnitudeFirst(
  current: number,
  target: number,
  closestPassing: number | undefined,
): IteratorObject<Value<number>> {
  const realGap = current - target;
  const sign = realGap > 0 ? 1 : -1;
  const passingGap = closestPassing !== undefined ? closestPassing - target : 0;
  if (!Number.isSafeInteger(realGap) || sign * passingGap < 0 || sign * passingGap >= sign * realGap) {
    // Distance too large to be computed exactly, nothing to shrink or context not lying between target and current
    return closestPassing !== undefined
      ? shrinkInteger(current, closestPassing, false)
      : shrinkInteger(current, target, true);
  }
  const distance = sign * realGap;
  const distanceBits = bitLength(distance);
  function* shrinkMagnitudeThenValue(): IteratorObject<Value<number>> {
    let passing = closestPassing;
    let passingBits = bitLength(sign * passingGap);
    if (passing === undefined) {
      yield new Value(target, undefined);
      passing = target;
    }
    while (distanceBits - passingBits >= MagnitudeMinBitsGap) {
      // Keeping nextBits bits, with passingBits < nextBits < distanceBits, gives a value strictly between passing and current
      const nextBits = Math.floor((distanceBits + passingBits) / 2);
      const next = target + sign * Math.floor(distance / 2 ** (distanceBits - nextBits));
      yield new Value(next, passing); // passing indicates the last passing value
      passing = next;
      passingBits = nextBits;
    }
    yield* shrinkInteger(current, passing, false);
    return undefined;
  }
  return shrinkMagnitudeThenValue();
}
