import type { Random } from '../../random/generator/Random.js';
import type { WithCloneMethod } from '../../check/symbols.js';
import { cloneIfNeeded, cloneMethod } from '../../check/symbols.js';
import { Arbitrary } from '../../check/arbitrary/definition/Arbitrary.js';
import { Value } from '../../check/arbitrary/definition/Value.js';
import { makeLazy, joinAll, nil } from '../../utils/iterator.js';

/** Items from index start (included) to index end (excluded) */
type ItemRange = [start: number, end: number];

/**
 * Contexts of the items, plus the ranges of items that the group phase still has to try (see tupleGroupShrink).
 * The ranges are undefined until the group phase starts (values coming from generate or built without context)
 * and empty once it is over.
 */
type TupleContext = unknown[] & { pendingGroups?: ItemRange[] };
type TupleExtendedValue<Ts> = Value<Ts> & { context: TupleContext };
/** Pending groups of the values whose group phase is over, shared as it never gets mutated */
const noPendingGroups: ItemRange[] = [];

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
 * Build the candidate of the group phase replacing some items of value, and record the ranges still pending.
 * Candidates of the item by item phase do not go through it: they are the bulk of long shrinks, and building them
 * from an array of replacements made long shrinks of small tuples about 10% slower.
 */
function tupleWithReplacements<Ts extends unknown[]>(
  arbs: ArbsArray<Ts>,
  value: Ts,
  safeContext: TupleContext,
  replacements: (Value<unknown> | undefined)[],
  pendingGroups: ItemRange[],
): TupleExtendedValue<Ts> {
  let cloneable = false;
  const vs = [] as unknown as Ts & unknown[];
  const ctxs: TupleContext = [];
  const mapped: (Value<unknown> | undefined)[] = []; // WARNING: Holey array
  for (let nestedIdx = 0; nestedIdx !== arbs.length; ++nestedIdx) {
    const replacement = replacements[nestedIdx];
    const nestedV =
      replacement !== undefined ? replacement : new Value(cloneIfNeeded(value[nestedIdx]), safeContext[nestedIdx]);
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
  ctxs.pendingGroups = pendingGroups;
  return new Value(vs, ctxs) as TupleExtendedValue<Ts>;
}

/**
 * Shrink the items one at a time, the other ones being kept unchanged.
 * The group phase is over for the values it produces.
 */
function tupleShrinkItemByItem<Ts extends unknown[]>(
  arbs: ArbsArray<Ts>,
  value: Ts,
  safeContext: TupleContext,
  itemShrinks: (idx: number) => IteratorObject<Value<unknown>>,
): IteratorObject<TupleExtendedValue<Ts>> {
  // shrinking one by one is the not the most comprehensive
  // but allows a reasonable number of entries in the shrink
  const shrinks: IteratorObject<TupleExtendedValue<Ts>>[] = [];
  for (let idx = 0; idx !== arbs.length; ++idx) {
    shrinks.push(
      makeLazy(() =>
        itemShrinks(idx).map((v) => {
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
          ctxs.pendingGroups = noPendingGroups;
          return new Value(vs, ctxs) as TupleExtendedValue<Ts>;
        }),
      ),
    );
  }
  return joinAll(shrinks);
}

/**
 * Shrink a tuple item by item, without group phase.
 * Callers rebuilding their tuple from scratch at each step (as GeneratorArbitrary does) cannot carry the ranges of the
 * group phase from one shrink to the next, and restarting it at each step would cost more executions than it saves.
 */
export function tupleShrink<Ts extends unknown[]>(
  arbs: ArbsArray<Ts>,
  value: Ts,
  context?: TupleContext,
): IteratorObject<TupleExtendedValue<Ts>> {
  const safeContext: TupleContext = Array.isArray(context) ? context : [];
  return tupleShrinkItemByItem(arbs, value, safeContext, (idx) => arbs[idx].shrink(value[idx], safeContext[idx]));
}

/**
 * Shrinks of the items, opened on first use. The group phase only peeks at the first shrink of the items while the
 * item by item phase goes through all of them, peeked ones included: the shrinker of an item gets called at most once
 * per stream of the tuple, as without group phase.
 */
function peekableItemShrinks<Ts extends unknown[]>(arbs: ArbsArray<Ts>, value: Ts, safeContext: TupleContext) {
  const streams: IteratorObject<Value<unknown>>[] = []; // WARNING: Holey array
  const firstShrinks: (Value<unknown> | null)[] = []; // WARNING: Holey array, null when the item cannot be shrunk
  const streamOf = (idx: number): IteratorObject<Value<unknown>> => {
    let stream = streams[idx];
    if (stream === undefined) {
      stream = arbs[idx].shrink(value[idx], safeContext[idx]);
      streams[idx] = stream;
    }
    return stream;
  };
  const firstShrinkOf = (idx: number): Value<unknown> | null => {
    let firstShrink = firstShrinks[idx];
    if (firstShrink === undefined) {
      const next = streamOf(idx).next();
      firstShrink = next.done ? null : next.value;
      firstShrinks[idx] = firstShrink;
    }
    return firstShrink;
  };
  const shrinksOf = (idx: number): IteratorObject<Value<unknown>> => {
    const firstShrink = firstShrinks[idx];
    if (firstShrink === undefined) {
      return streamOf(idx);
    }
    return firstShrink !== null ? joinAll([Iterator.from([firstShrink]), streamOf(idx)]) : nil;
  };
  return { firstShrinkOf, shrinksOf };
}

/**
 * Group phase: replace all the items of a range by their first shrink at once, from the whole tuple to smaller and
 * smaller ranges. Being asked for the next candidate means that the previous one did not fail, so the range it
 * simplified holds at least one item that matters: we then try its two halves. When a candidate fails, the ranges
 * still pending travel in its context and the next shrink goes on with them.
 * Each range is tried at most once per lineage of values: at most n-1 candidates for n items, and about 2k.log2(n/k)
 * when only k items matter.
 */
function* tupleGroupShrink<Ts extends unknown[]>(
  arbs: ArbsArray<Ts>,
  value: Ts,
  safeContext: TupleContext,
  pendingGroups: ItemRange[],
  firstShrinkOf: (idx: number) => Value<unknown> | null,
): Generator<TupleExtendedValue<Ts>> {
  // Next ranges to try as [start, end, number of items changed by the range they have been split from]:
  // a range changing the very same items as its parent would only replay the candidate of its parent
  const pending: [number, number, number][] = pendingGroups.map(([start, end]) => [start, end, 0]);
  for (let range = pending.shift(); range !== undefined; range = pending.shift()) {
    const [start, end, parentNumChanges] = range;
    const replacements: (Value<unknown> | undefined)[] = []; // WARNING: Holey array
    let numChanges = 0;
    for (let idx = start; idx !== end; ++idx) {
      const firstShrink = firstShrinkOf(idx);
      if (firstShrink !== null) {
        replacements[idx] = firstShrink;
        ++numChanges;
      }
    }
    if (numChanges < 2) {
      continue; // a single item is covered by the item by item phase, and so are the sub-ranges of this range
    }
    if (numChanges !== parentNumChanges) {
      const stillPending = pending.map(([s, e]): ItemRange => [s, e]); // taken over by the next shrink on failure
      yield tupleWithReplacements(arbs, value, safeContext, replacements, stillPending);
    }
    // The candidate of this range (or the identical one of its parent) did not fail: at least one of the changed items
    // matters, so we try the halves of the range, unless they would be too small to be worth a candidate of their own
    if (end - start >= 4) {
      const middle = start + ((end - start) >> 1);
      pending.unshift([start, middle, numChanges], [middle, end, numChanges]);
    }
  }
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
    const safeContext: TupleContext = Array.isArray(context) ? context : [];
    const pendingGroups: ItemRange[] =
      safeContext.pendingGroups !== undefined ? safeContext.pendingGroups : [[0, this.arbs.length]];
    if (pendingGroups.length === 0 || this.arbs.length < 2) {
      return tupleShrink(this.arbs, value, safeContext); // group phase over, or no item to group with
    }
    const { firstShrinkOf, shrinksOf } = peekableItemShrinks(this.arbs, value, safeContext);
    return joinAll([
      makeLazy(() => tupleGroupShrink(this.arbs, value, safeContext, pendingGroups, firstShrinkOf)),
      tupleShrinkItemByItem(this.arbs, value, safeContext, shrinksOf),
    ]);
  }
}
