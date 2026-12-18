import { Arbitrary } from '../../check/arbitrary/definition/Arbitrary.js';
import { Value } from '../../check/arbitrary/definition/Value.js';
import type { Random } from '../../random/generator/Random.js';
import type { BiasedIntegerModes } from './helpers/BiasedIntegerModes.js';
import {
  biasedIntegerPoint,
  biasedPointIndex,
  buildBiasedIntegerModes,
  buildBiasedIntegerPoints,
  generateBiasedInteger,
  legacyRangeIndex,
} from './helpers/BiasedIntegerModes.js';
import { integerLogLike, biasNumericRange } from './helpers/BiasNumericRange.js';
import { nextModeSelector } from './helpers/ModeSelector.js';
import { shrinkInteger } from './helpers/ShrinkInteger.js';

export class IntegerArbitrary extends Arbitrary<number> {
  // Ranges to be applied in case of biased generate when restricted to the legacy bias
  private readonly legacyRanges: { min: number; max: number }[] | undefined;
  // Limits of the selectors of the exact values of the biased generate, computed on first use
  private biasedPoints: number[] | undefined;
  // Other modes of the biased generate, computed on first use of one of them
  private biasedModes: BiasedIntegerModes | undefined;

  /**
   * @param min - Lower bound for the generated integers (included)
   * @param max - Upper bound for the generated integers (included)
   * @param legacyBias - When true the biased generate is restricted to values close to zero and to the bounds.
   * To be used when the integers are not quantities but indexes into a set of items: neither exact bounds, nor
   * magnitudes, nor representation boundaries mean anything for them
   */
  constructor(
    readonly min: number,
    readonly max: number,
    legacyBias: boolean = false,
  ) {
    super();
    this.legacyRanges = legacyBias ? biasNumericRange(min, max, integerLogLike) : undefined;
    this.biasedPoints = undefined;
    this.biasedModes = undefined;
  }

  generate(mrng: Random, biasFactor: number | undefined): Value<number> {
    if (biasFactor !== undefined) {
      const selector = nextModeSelector(mrng);
      if (selector < 1 / biasFactor) {
        // selector * biasFactor is uniform in the range 0 (included) to 1 (excluded)
        return this.generateBiased(mrng, selector * biasFactor);
      }
    }
    return new Value(mrng.nextInt(this.min, this.max), undefined);
  }

  private generateBiased(mrng: Random, selector: number): Value<number> {
    if (this.legacyRanges !== undefined) {
      const range = this.legacyRanges[legacyRangeIndex(selector, this.legacyRanges.length)];
      return new Value(mrng.nextInt(range.min, range.max), undefined);
    }
    // Exact values own the first selectors: most biased generations do not need anything else
    const pointLimits = (this.biasedPoints ??= buildBiasedIntegerPoints(this.min, this.max));
    const pointIndex = biasedPointIndex(pointLimits, selector);
    if (pointIndex !== -1) {
      return new Value(biasedIntegerPoint(pointIndex, this.min, this.max), undefined);
    }
    const modes = (this.biasedModes ??= buildBiasedIntegerModes(this.min, this.max, pointLimits));
    return new Value(generateBiasedInteger(modes, selector, mrng), undefined);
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
      const target = this.min <= 0 && this.max >= 0 ? 0 : this.min < 0 ? this.max : this.min;
      return shrinkInteger(current, target, true);
    }
    if (this.isLastChanceTry(current, context)) {
      // Last chance try...
      // context is set to undefined, so that shrink will restart
      // without any assumptions in case our try find yet another bug
      return Iterator.from([new Value(context, undefined)]);
    }
    // Normal shrink process
    return shrinkInteger(current, context, false);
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
