import type { Random } from '../../random/generator/Random.js';
import { Arbitrary } from '../../check/arbitrary/definition/Arbitrary.js';
import { Value } from '../../check/arbitrary/definition/Value.js';
import { biasNumericRange, bigIntLogLike } from './helpers/BiasNumericRange.js';
import { shrinkBigInt, shrinkBigIntMagnitudeFirst } from './helpers/ShrinkBigInt.js';

/**
 * Minimal range (max - min) for the shrinker to bisect on the magnitude first (same as for integers, see IntegerArbitrary.ts)
 */
const MagnitudeFirstMinRange = 1n << 20n;

export class BigIntArbitrary extends Arbitrary<bigint> {
  private readonly magnitudeFirst: boolean;
  constructor(
    readonly min: bigint,
    readonly max: bigint,
    // Set for integers whose magnitude says nothing about how simple the value they encode is (eg.: indexes of doubles)
    noMagnitudeFirstShrink: boolean = false,
  ) {
    super();
    this.magnitudeFirst = !noMagnitudeFirstShrink && max - min >= MagnitudeFirstMinRange;
  }

  generate(mrng: Random, biasFactor: number | undefined): Value<bigint> {
    const range = this.computeGenerateRange(mrng, biasFactor);
    return new Value(mrng.nextBigInt(range.min, range.max), undefined);
  }
  private computeGenerateRange(mrng: Random, biasFactor: number | undefined): { min: bigint; max: bigint } {
    if (biasFactor === undefined || mrng.nextInt(1, biasFactor) !== 1) {
      return { min: this.min, max: this.max };
    }
    const ranges = biasNumericRange(this.min, this.max, bigIntLogLike);
    if (ranges.length === 1) {
      return ranges[0];
    }
    const id = mrng.nextInt(-2 * (ranges.length - 1), ranges.length - 2); // 1st range has the highest priority
    return id < 0 ? ranges[0] : ranges[id + 1];
  }

  canShrinkWithoutContext(value: unknown): value is bigint {
    return typeof value === 'bigint' && this.min <= value && value <= this.max;
  }

  shrink(current: bigint, context?: unknown): IteratorObject<Value<bigint>> {
    if (!BigIntArbitrary.isValidContext(current, context)) {
      // No context:
      //   Take default target and shrink towards it
      //   Try the target on first try
      const target = this.defaultTarget();
      return this.magnitudeFirst
        ? shrinkBigIntMagnitudeFirst(current, target, undefined)
        : shrinkBigInt(current, target, true);
    }
    if (this.isLastChanceTry(current, context)) {
      // Last chance try...
      // context is set to undefined, so that shrink will restart
      // without any assumptions in case our try find yet another bug
      return Iterator.from([new Value(context, undefined)]);
    }
    // Normal shrink process
    return this.magnitudeFirst
      ? shrinkBigIntMagnitudeFirst(current, this.defaultTarget(), context)
      : shrinkBigInt(current, context, false);
  }

  private defaultTarget(): bigint {
    // min <= 0 && max >= 0   => shrink towards zero
    if (this.min <= 0 && this.max >= 0) {
      return 0n;
    }
    // min < 0                => shrink towards max (closer to zero)
    // otherwise              => shrink towards min (closer to zero)
    return this.min < 0 ? this.max : this.min;
  }

  private isLastChanceTry(current: bigint, context: bigint): boolean {
    // Last chance corresponds to scenario where shrink should be empty
    // But we try a last thing just in case it can work
    if (current > 0) return current === context + 1n && current > this.min;
    if (current < 0) return current === context - 1n && current < this.max;
    return false;
  }

  private static isValidContext(current: bigint, context?: unknown): context is bigint {
    // Context contains a value between zero and current that is known to be
    // the closer to zero passing value*.
    // *More precisely: our shrinker will not try something closer to zero
    if (context === undefined) {
      return false;
    }
    if (typeof context !== 'bigint') {
      throw new Error(`Invalid context type passed to BigIntArbitrary (#1)`);
    }
    const differentSigns = (current > 0 && context < 0) || (current < 0 && context > 0);
    if (context !== 0n && differentSigns) {
      throw new Error(`Invalid context value passed to BigIntArbitrary (#2)`);
    }
    return true;
  }
}
