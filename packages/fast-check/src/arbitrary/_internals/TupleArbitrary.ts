import type { Random } from '../../random/generator/Random.js';
import type { WithCloneMethod } from '../../check/symbols.js';
import { cloneIfNeeded, cloneMethod } from '../../check/symbols.js';
import { Arbitrary } from '../../check/arbitrary/definition/Arbitrary.js';
import { Value } from '../../check/arbitrary/definition/Value.js';
import { makeLazy, joinAll } from '../../utils/iterator.js';

// Contexts of the items, along with the index of the item whose shrink produced the value (unset if not from a shrink)
type TupleContext = unknown[] & { resumeAt?: number };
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

export function tupleShrink<Ts extends unknown[]>(
  arbs: ArbsArray<Ts>,
  value: Ts,
  context?: TupleContext,
): IteratorObject<TupleExtendedValue<Ts>> {
  // shrinking one by one is the not the most comprehensive
  // but allows a reasonable number of entries in the shrink
  const shrinks: IteratorObject<TupleExtendedValue<Ts>>[] = [];
  const safeContext: TupleContext = Array.isArray(context) ? context : [];
  // Resume from the item whose shrink produced the value rather than from the first one: the shrinks of the items tried
  // before it all passed on a value only differing by this item, trying them again first would make every successful
  // shrink pay for them again. They still come last (wrap around), so the candidates stay the same.
  const resumeAt = safeContext.resumeAt ?? 0;
  for (let offset = 0; offset !== arbs.length; ++offset) {
    const idx = (resumeAt + offset) % arbs.length;
    shrinks.push(
      makeLazy(() =>
        arbs[idx].shrink(value[idx], safeContext[idx]).map((v) => {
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
          ctxs.resumeAt = idx;
          return new Value(vs, ctxs) as TupleExtendedValue<Ts>;
        }),
      ),
    );
  }
  return joinAll(shrinks);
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
