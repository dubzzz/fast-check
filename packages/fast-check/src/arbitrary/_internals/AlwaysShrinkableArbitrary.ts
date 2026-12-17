import { Arbitrary } from '../../check/arbitrary/definition/Arbitrary.js';
import type { Value } from '../../check/arbitrary/definition/Value.js';
import type { Random } from '../../random/generator/Random.js';
import { nil } from '../../utils/iterator.js';
import { noUndefinedAsContext, UndefinedContextPlaceholder } from './helpers/NoUndefinedAsContext.js';
import type { NumericHandle } from './helpers/NumericHandle.js';
import { getNumericHandle, hasNumericHandle } from './helpers/NumericHandle.js';

/**
 * Arbitrary considering any value as shrinkable whatever the received context.
 * In case the context corresponds to nil, it will be checked when calling shrink:
 * valid would mean stream coming from shrink, otherwise empty stream
 */
export class AlwaysShrinkableArbitrary<Ts> extends Arbitrary<Ts> {
  constructor(readonly arb: Arbitrary<Ts>) {
    super();
  }

  generate(mrng: Random, biasFactor: number | undefined): Value<Ts> {
    const value = this.arb.generate(mrng, biasFactor);
    return noUndefinedAsContext(value);
  }

  canShrinkWithoutContext(_value: unknown): _value is Ts {
    return true;
  }

  shrink(value: Ts, context: unknown): IteratorObject<Value<Ts>> {
    if (context === undefined && !this.arb.canShrinkWithoutContext(value)) {
      // This arbitrary will never produce any context being `undefined`
      // neither during `generate` nor during `shrink`
      return nil;
    }
    const safeContext = context !== UndefinedContextPlaceholder ? context : undefined;
    return this.arb.shrink(value, safeContext).map(noUndefinedAsContext);
  }

  /**
   * Forward the numeric handles of the wrapped arbitrary, if any (see NumericHandle)
   * @internal
   */
  canHaveNumericHandle(): boolean {
    return hasNumericHandle(this.arb);
  }

  /** @internal */
  numericHandle(value: Ts, context: unknown): NumericHandle<Ts> | undefined {
    if (context === undefined && !this.arb.canShrinkWithoutContext(value)) {
      return undefined;
    }
    const safeContext = context !== UndefinedContextPlaceholder ? context : undefined;
    const handle = getNumericHandle(this.arb, value, safeContext);
    if (handle === undefined) {
      return undefined;
    }
    return { distance: handle.distance, move: (delta) => noUndefinedAsContext(handle.move(delta)) };
  }
}
