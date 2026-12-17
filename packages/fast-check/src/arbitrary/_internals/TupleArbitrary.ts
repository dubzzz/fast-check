import type { Random } from '../../random/generator/Random.js';
import type { WithCloneMethod } from '../../check/symbols.js';
import { cloneIfNeeded, cloneMethod } from '../../check/symbols.js';
import { Arbitrary } from '../../check/arbitrary/definition/Arbitrary.js';
import { Value } from '../../check/arbitrary/definition/Value.js';
import { makeLazy, joinAll, nil } from '../../utils/iterator.js';
import type { NumericHandle } from './helpers/NumericHandle.js';
import { getNumericHandle, hasNumericHandle } from './helpers/NumericHandle.js';
import { jointNumericShrink } from './helpers/JointNumericShrink.js';

// last: index of the item whose shrink produced the value (greatest moved index for joint moves)
// joint: numeric items to be moved together first, along with the context of their previous joint move if any
type TupleContext = unknown[] & { last?: number; joint?: TupleJointContext };
type TupleJointContext = { indices: number[]; context: unknown };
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
 * Build the tuple where the items at indices have been replaced by their moved values
 */
function tupleWithMovedItems<Ts extends unknown[]>(
  arbs: ArbsArray<Ts>,
  value: Ts,
  safeContext: TupleContext,
  joint: TupleJointContext,
  moved: Value<unknown>[],
): TupleExtendedValue<Ts> {
  let cloneable = false;
  const vs = [] as unknown as Ts & unknown[];
  const ctxs: TupleContext = [];
  const mapped = [] as ValuesArray<Ts>; // WARNING: Holey array
  for (let nestedIdx = 0; nestedIdx !== arbs.length; ++nestedIdx) {
    const movedIdx = joint.indices.indexOf(nestedIdx);
    const nestedV =
      movedIdx !== -1 ? moved[movedIdx] : new Value(cloneIfNeeded(value[nestedIdx]), safeContext[nestedIdx]);
    if (nestedV.hasToBeCloned) {
      cloneable = true;
      mapped[nestedIdx] = nestedV as Value<Ts[number]>;
    }
    vs.push(nestedV.value);
    ctxs.push(nestedV.context);
  }
  if (cloneable) {
    tupleMakeItCloneable(vs, ctxs, mapped);
  }
  ctxs.last = joint.indices[joint.indices.length - 1];
  ctxs.joint = joint;
  return new Value(vs, ctxs) as TupleExtendedValue<Ts>;
}

/**
 * Move the numeric items listed by joint towards their targets by the same amount
 */
function tupleJointShrink<Ts extends unknown[]>(
  arbs: ArbsArray<Ts>,
  value: Ts,
  safeContext: TupleContext,
  joint: TupleJointContext,
): IteratorObject<TupleExtendedValue<Ts>> {
  const handles: NumericHandle<unknown>[] = [];
  for (const idx of joint.indices) {
    const handle = getNumericHandle<unknown>(arbs[idx], value[idx], safeContext[idx]);
    if (handle === undefined) {
      return nil;
    }
    handles.push(handle);
  }
  return jointNumericShrink(handles, joint.context).map(({ moved, context }) =>
    tupleWithMovedItems(arbs, value, safeContext, { indices: joint.indices, context }, moved),
  );
}

/**
 * Numeric items at the same distance from their targets (eg.: equal values) may only fail together:
 * each group of them is moved by the smallest possible amount, if it fails the next shrink searches for the biggest move
 */
function* tupleGroupShrink<Ts extends unknown[]>(
  arbs: ArbsArray<Ts>,
  value: Ts,
  safeContext: TupleContext,
  numericItems: boolean[],
): IteratorObject<TupleExtendedValue<Ts>> {
  const groups = new Map<bigint, { indices: number[]; handles: NumericHandle<unknown>[] }>();
  for (let idx = 0; idx !== arbs.length; ++idx) {
    const handle = numericItems[idx] ? getNumericHandle<unknown>(arbs[idx], value[idx], safeContext[idx]) : undefined;
    if (handle === undefined || handle.distance === 0n) {
      continue;
    }
    const group = groups.get(handle.distance);
    if (group === undefined) {
      groups.set(handle.distance, { indices: [idx], handles: [handle] });
    } else {
      group.indices.push(idx);
      group.handles.push(handle);
    }
  }
  for (const { indices, handles } of groups.values()) {
    if (indices.length >= 2) {
      const moved = handles.map((handle) => handle.move(1n));
      yield tupleWithMovedItems(arbs, value, safeContext, { indices, context: undefined }, moved);
    }
  }
  return undefined;
}

/**
 * Shrink a tuple item by item
 * @param numericItems - Items able to provide numeric handles: when defined, the shrink also tries to move them together.
 * Only for callers passing the context of the tuple from one shrink to the next, otherwise linked items would
 * be moved together by the smallest amount at each step.
 */
export function tupleShrink<Ts extends unknown[]>(
  arbs: ArbsArray<Ts>,
  value: Ts,
  context?: TupleContext,
  numericItems?: boolean[],
): IteratorObject<TupleExtendedValue<Ts>> {
  // shrinking one by one is the not the most comprehensive
  // but allows a reasonable number of entries in the shrink
  const shrinks: IteratorObject<TupleExtendedValue<Ts>>[] = [];
  const safeContext: TupleContext = Array.isArray(context) ? context : [];
  const joint = numericItems !== undefined ? safeContext.joint : undefined;
  if (joint !== undefined) {
    shrinks.push(makeLazy(() => tupleJointShrink(arbs, value, safeContext, joint)));
  }
  const last = safeContext.last;
  for (let idx = 0; idx !== arbs.length; ++idx) {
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
          if (numericItems !== undefined) {
            ctxs.last = idx;
            if (last !== undefined && idx < last && numericItems[idx] && numericItems[last]) {
              // No shrink of item idx failed before item last moved, but now one does: both items are probably linked,
              // moving them one at a time would zig-zag between them so the next shrink starts by moving them together
              ctxs.joint = { indices: [idx, last], context: undefined };
            }
          }
          return new Value(vs, ctxs) as TupleExtendedValue<Ts>;
        }),
      ),
    );
  }
  if (numericItems !== undefined) {
    shrinks.push(tupleGroupShrink(arbs, value, safeContext, numericItems));
  }
  return joinAll(shrinks);
}

type ArbsArray<Ts extends unknown[]> = { [K in keyof Ts]: Arbitrary<Ts[K]> };
type ValuesArray<Ts extends unknown[]> = { [K in keyof Ts]?: Value<Ts[K]> };

export class TupleArbitrary<Ts extends unknown[]> extends Arbitrary<Ts> {
  // Items able to provide numeric handles, undefined when less than two of them can (nothing to move together)
  private readonly numericItems: boolean[] | undefined;
  constructor(readonly arbs: ArbsArray<Ts>) {
    super();
    const numericItems = arbs.map((arb) => hasNumericHandle(arb));
    this.numericItems = numericItems.filter((isNumeric) => isNumeric).length >= 2 ? numericItems : undefined;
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
    return tupleShrink(this.arbs, value, context as TupleContext | undefined, this.numericItems);
  }
}
