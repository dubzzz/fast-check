import type { Random } from '../../random/generator/Random.js';
import { Arbitrary } from '../../check/arbitrary/definition/Arbitrary.js';
import { Value } from '../../check/arbitrary/definition/Value.js';
import type { BiasedBigIntModes } from './helpers/BiasedIntegerModes.js';
import {
  biasedBigIntPoint,
  biasedPointIndex,
  buildBiasedBigIntModes,
  buildBiasedBigIntPoints,
  generateBiasedBigInt,
  legacyRangeIndex,
} from './helpers/BiasedIntegerModes.js';
import { biasNumericRange, bigIntLogLike } from './helpers/BiasNumericRange.js';
import { nextModeSelector } from './helpers/ModeSelector.js';
import { shrinkBigInt } from './helpers/ShrinkBigInt.js';

export class BigIntArbitrary extends Arbitrary<bigint> {
  // Ranges to be applied in case of biased generate when restricted to the legacy bias, computed on first use
  private legacyRanges: { min: bigint; max: bigint }[] | undefined;
  // Limits of the selectors of the exact values of the biased generate, computed on first use
  private biasedPoints: number[] | undefined;
  // Other modes of the biased generate, computed on first use of one of them
  private biasedModes: BiasedBigIntModes | undefined;

  /**
   * @param min - Lower bound for the generated bigints (included)
   * @param max - Upper bound for the generated bigints (included)
   * @param legacyBias - When true the biased generate is restricted to values close to zero and to the bounds.
   * To be used when the bigints are not quantities but indexes into a set of items: neither exact bounds, nor
   * magnitudes, nor representation boundaries mean anything for them
   * @param defaultedBounds - Bounds not chosen by the user but defaulted by the caller, as a combination of the flags
   * DefaultedMin and DefaultedMax: they are not limits of the values of the user, the biased generate barely uses them
   */
  constructor(
    readonly min: bigint,
    readonly max: bigint,
    private readonly legacyBias: boolean = false,
    private readonly defaultedBounds: number = 0,
  ) {
    super();
    this.legacyRanges = undefined;
    this.biasedPoints = undefined;
    this.biasedModes = undefined;
  }

  generate(mrng: Random, biasFactor: number | undefined): Value<bigint> {
    if (biasFactor !== undefined) {
      const selector = nextModeSelector(mrng);
      if (selector < 1 / biasFactor) {
        // selector * biasFactor is uniform in the range 0 (included) to 1 (excluded)
        return this.generateBiased(mrng, selector * biasFactor);
      }
    }
    return new Value(mrng.nextBigInt(this.min, this.max), undefined);
  }

  private generateBiased(mrng: Random, selector: number): Value<bigint> {
    if (this.legacyBias) {
      if (this.legacyRanges === undefined) {
        this.legacyRanges = biasNumericRange(this.min, this.max, bigIntLogLike);
      }
      const range = this.legacyRanges[legacyRangeIndex(selector, this.legacyRanges.length)];
      return new Value(mrng.nextBigInt(range.min, range.max), undefined);
    }
    // Exact values own the first selectors: most biased generations do not need anything else
    const pointLimits = (this.biasedPoints ??= buildBiasedBigIntPoints(this.min, this.max, this.defaultedBounds));
    const pointIndex = biasedPointIndex(pointLimits, selector);
    if (pointIndex !== -1) {
      return new Value(biasedBigIntPoint(pointIndex, this.min, this.max), undefined);
    }
    const modes = (this.biasedModes ??= buildBiasedBigIntModes(this.min, this.max, pointLimits, this.defaultedBounds));
    return new Value(generateBiasedBigInt(modes, selector, mrng), undefined);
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
      return shrinkBigInt(current, target, true);
    }
    if (this.isLastChanceTry(current, context)) {
      // Last chance try...
      // context is set to undefined, so that shrink will restart
      // without any assumptions in case our try find yet another bug
      return Iterator.from([new Value(context, undefined)]);
    }
    // Normal shrink process
    return shrinkBigInt(current, context, false);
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
