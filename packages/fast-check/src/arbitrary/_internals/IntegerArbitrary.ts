import { Arbitrary } from '../../check/arbitrary/definition/Arbitrary.js';
import { Value } from '../../check/arbitrary/definition/Value.js';
import type { Random } from '../../random/generator/Random.js';
import { integerLogLike, biasNumericRange } from './helpers/BiasNumericRange.js';
import { shrinkInteger, shrinkIntegerMagnitudeFirst } from './helpers/ShrinkInteger.js';

/**
 * Minimal range (max - min) for the shrinker to bisect on the magnitude first.
 * In smaller ranges (lengths of arrays, most characters...), the smallest failing value is rarely orders of magnitude
 * closer to the target than the generated one: the arithmetic bisection alone costs fewer runs there.
 */
const MagnitudeFirstMinRange = 2 ** 20;

export class IntegerArbitrary extends Arbitrary<number> {
  private readonly ranges: { min: number; max: number }[];
  private readonly magnitudeFirst: boolean;
  constructor(
    readonly min: number,
    readonly max: number,
    // Set for integers whose magnitude says nothing about how simple the value they encode is (eg.: indexes of floats)
    noMagnitudeFirstShrink: boolean = false,
  ) {
    super();
    // Precompute the ranges to be applied in case of biased generate
    this.ranges = biasNumericRange(min, max, integerLogLike);
    this.magnitudeFirst = !noMagnitudeFirstShrink && max - min >= MagnitudeFirstMinRange;
  }

  generate(mrng: Random, biasFactor: number | undefined): Value<number> {
    if (biasFactor === undefined || mrng.nextInt(1, biasFactor) !== 1) {
      return new Value(mrng.nextInt(this.min, this.max), undefined);
    }
    const ranges = this.ranges;
    if (ranges.length === 1) {
      const range = ranges[0];
      return new Value(mrng.nextInt(range.min, range.max), undefined);
    }
    const id = mrng.nextInt(-2 * (ranges.length - 1), ranges.length - 2);
    const range = id < 0 ? ranges[0] : ranges[id + 1]; // 1st range has the highest priority
    return new Value(mrng.nextInt(range.min, range.max), undefined);
  }

  canShrinkWithoutContext(value: unknown): value is number {
    return (
      typeof value === 'number' &&
      Number.isInteger(value) &&
      !Object.is(value, -0) &&
      this.min <= value &&
      value <= this.max
    );
  }

  shrink(current: number, context?: unknown): IteratorObject<Value<number>> {
    if (!IntegerArbitrary.isValidContext(current, context)) {
      // No context:
      //   Take default target and shrink towards it
      //    - min <= 0 && max >= 0  => shrink towards zero
      //    - min < 0               => shrink towards max (closer to zero)
      //    - otherwise             => shrink towards min (closer to zero)
      //   Try the target on first try
      const target = this.defaultTarget();
      return this.magnitudeFirst
        ? shrinkIntegerMagnitudeFirst(current, target, undefined)
        : shrinkInteger(current, target, true);
    }
    if (this.isLastChanceTry(current, context)) {
      // Last chance try...
      // context is set to undefined, so that shrink will restart
      // without any assumptions in case our try find yet another bug
      return Iterator.from([new Value(context, undefined)]);
    }
    // Normal shrink process
    return this.magnitudeFirst
      ? shrinkIntegerMagnitudeFirst(current, this.defaultTarget(), context)
      : shrinkInteger(current, context, false);
  }

  private defaultTarget(): number {
    return this.min <= 0 && this.max >= 0 ? 0 : this.min < 0 ? this.max : this.min;
  }

  private isLastChanceTry(current: number, context: number): boolean {
    // If true...
    // We already reached what we thought to be the minimal failing value.
    // But in-between other values may have shrunk (values coming from other arbitraries).
    // In order to check if they impacted us, we just try to move very close to our current value.
    // It is not ideal but it can help restart a shrinking process that stopped too early.
    if (current > 0) return current === context + 1 && current > this.min;
    if (current < 0) return current === context - 1 && current < this.max;
    return false;
  }

  private static isValidContext(current: number, context?: unknown): context is number {
    // Context contains a value between zero and current that is known to be
    // the closer to zero passing value*.
    // *More precisely: our shrinker will not try something closer to zero
    if (context === undefined) {
      return false;
    }
    if (typeof context !== 'number') {
      throw new Error(`Invalid context type passed to IntegerArbitrary (#1)`);
    }
    if (context !== 0 && Math.sign(current) !== Math.sign(context)) {
      throw new Error(`Invalid context value passed to IntegerArbitrary (#2)`);
    }
    return true;
  }
}
