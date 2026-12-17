import type { Random } from '../../random/generator/Random.js';
import type { WithCloneMethod } from '../../check/symbols.js';
import { cloneIfNeeded, cloneMethod, hasCloneMethod } from '../../check/symbols.js';
import { Arbitrary } from '../../check/arbitrary/definition/Arbitrary.js';
import { Value } from '../../check/arbitrary/definition/Value.js';

type TupleContext = unknown[];
type TupleExtendedValue<Ts> = Value<Ts> & { context: TupleContext };

function tupleMakeItCloneable<TValue>(
  vs: TValue[],
  ctxs: TupleContext,
  values: (Value<TValue> | undefined)[],
): WithCloneMethod<TValue[]> {
  return Object.defineProperty(vs, cloneMethod, {
    value: () => {
      const cloned: TValue[] = [];
      for (let idx = 0; idx !== values.length; ++idx) {
        let current = values[idx];
        if (current === undefined) {
          current = new Value(vs[idx], ctxs[idx]); // backfill missing indices in values. Each missing idx is simply a dummy Value instance
        }
        cloned.push(current.value); // push potentially cloned values
      }
      tupleMakeItCloneable(cloned, ctxs, values);
      return cloned;
    },
  }) as unknown as WithCloneMethod<TValue[]>;
}

/**
 * Copy the items of `value` and their contexts, or return `undefined` if one of the items has to be cloned.
 * The copies hold the first `arbs.length` entries of `value` and `safeContext`: the entries read by the generic path of `tupleShrink`.
 */
function tupleCopyIfNoCloneNeeded<Ts extends unknown[]>(
  arbs: ArbsArray<Ts>,
  value: Ts,
  safeContext: TupleContext,
): { items: unknown[]; contexts: TupleContext } | undefined {
  const items: unknown[] = [];
  const contexts: TupleContext = [];
  for (let idx = 0; idx !== arbs.length; ++idx) {
    const item = value[idx];
    if (hasCloneMethod(item)) {
      return undefined;
    }
    items.push(item);
    contexts.push(safeContext[idx]);
  }
  return { items, contexts };
}

export function* tupleShrink<Ts extends unknown[]>(
  arbs: ArbsArray<Ts>,
  value: Ts,
  context?: TupleContext,
): IteratorObject<TupleExtendedValue<Ts>> {
  // shrinking one by one is the not the most comprehensive
  // but allows a reasonable number of entries in the shrink
  const safeContext: TupleContext = Array.isArray(context) ? context : [];
  // When nothing has to be cloned, a shrunk tuple only differs from these copies by the shrunk item and its context,
  // so it can be built from them without building one Value per item
  const copies = tupleCopyIfNoCloneNeeded(arbs, value, safeContext);
  for (let idx = 0; idx !== arbs.length; ++idx) {
    const shrinks = arbs[idx].shrink(value[idx], safeContext[idx]);
    for (let cur = shrinks.next(); !cur.done; cur = shrinks.next()) {
      const v = cur.value;
      if (copies !== undefined && !v.hasToBeCloned) {
        const vs = copies.items.slice();
        vs[idx] = v.value;
        const ctxs = copies.contexts.slice();
        ctxs[idx] = v.context;
        yield new Value(vs as Ts, ctxs) as TupleExtendedValue<Ts>;
        continue;
      }
      let cloneable = false;
      const vs = [] as unknown as Ts & unknown[];
      const ctxs: TupleContext = [];
      const mapped = [] as ValuesArray<Ts>; // WARNING: Holey array
      for (let nestedIdx = 0; nestedIdx !== arbs.length; ++nestedIdx) {
        const nestedV = nestedIdx === idx ? v : new Value(cloneIfNeeded(value[nestedIdx]), safeContext[nestedIdx]);
        if (nestedV.hasToBeCloned) {
          cloneable = true;
          mapped[nestedIdx] = nestedV;
        }
        vs.push(nestedV.value);
        ctxs.push(nestedV.context);
      }
      if (cloneable) {
        tupleMakeItCloneable(vs, ctxs, mapped);
      }
      yield new Value(vs, ctxs) as TupleExtendedValue<Ts>;
    }
  }
  return undefined;
}

type ArbsArray<Ts extends unknown[]> = { [K in keyof Ts]: Arbitrary<Ts[K]> };
type ValuesArray<Ts extends unknown[]> = { [K in keyof Ts]?: Value<Ts[K]> };

export class TupleArbitrary<Ts extends unknown[]> extends Arbitrary<Ts> {
  constructor(readonly arbs: ArbsArray<Ts>) {
    super();
  }
  generate(mrng: Random, biasFactor: number | undefined): Value<Ts> {
    let cloneable = false;
    const vs = [] as unknown as Ts & unknown[];
    const ctxs: TupleContext = [];
    const mapped = [] as ValuesArray<Ts>; // WARNING: Holey array
    for (let idx = 0; idx !== this.arbs.length; ++idx) {
      const v = this.arbs[idx].generate(mrng, biasFactor);
      if (v.hasToBeCloned) {
        cloneable = true;
        mapped[idx] = v;
      }
      vs.push(v.value);
      ctxs.push(v.context);
    }
    if (cloneable) {
      tupleMakeItCloneable(vs, ctxs, mapped);
    }
    return new Value(vs, ctxs) as TupleExtendedValue<Ts>;
  }
  canShrinkWithoutContext(value: unknown): value is Ts {
    if (!Array.isArray(value) || value.length !== this.arbs.length) {
      return false;
    }
    for (let index = 0; index !== this.arbs.length; ++index) {
      if (!this.arbs[index].canShrinkWithoutContext(value[index])) {
        return false;
      }
    }
    return true;
  }
  shrink(value: Ts, context?: unknown): IteratorObject<Value<Ts>> {
    return tupleShrink(this.arbs, value, context as TupleContext | undefined);
  }
}
