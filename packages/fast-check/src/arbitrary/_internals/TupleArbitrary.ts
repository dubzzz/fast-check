import type { Random } from '../../random/generator/Random.js';
import type { WithCloneMethod } from '../../check/symbols.js';
import { cloneIfNeeded, cloneMethod } from '../../check/symbols.js';
import { Arbitrary } from '../../check/arbitrary/definition/Arbitrary.js';
import { Value } from '../../check/arbitrary/definition/Value.js';
import { makeLazy, joinAll } from '../../utils/iterator.js';
import { haveSameShape, mayHaveSameShape } from './helpers/SameShapeArbitraries.js';
import { groupEqualValues, zipWhileEqualValues } from './helpers/EqualValues.js';
import { nextModeSelector } from './helpers/ModeSelector.js';

type TupleContext = unknown[];
type TupleExtendedValue<Ts> = Value<Ts> & { context: TupleContext };

/** Marker put onto the contexts of the tuples produced by shrinking equal entries together */
const JointShrinkMarker = Symbol('jointShrink');
type MarkedTupleContext = TupleContext & { [JointShrinkMarker]?: boolean };

/**
 * Siblings able to be equal to one of the siblings defined before them
 */
type EqualSiblings = {
  /** For each sibling: index of the closest previous sibling having the same shape, the one it can replay, -1 if none */
  sources: number[];
  /** Indices of the siblings able to replay a previous one, never empty */
  replayable: number[];
  /** When all the replayable siblings are replayed: for each sibling, the sibling whose generation it replays, -1 if none */
  allRoots: number[];
  /** When all the replayable siblings are replayed: for each sibling, the last sibling replaying it, -1 if none */
  allLastReplays: number[];
};

/**
 * Share of the biased tuples, one tuple over biasFactor being biased, having equal siblings.
 * About 4% of the runs over the default 100 runs: enough to see equal siblings in almost every batch of runs, while
 * properties excluding them with fc.pre(a !== b) only reject a small share of their runs.
 */
const EqualSiblingsShare = 0.125;
/** Share of the tuples with equal siblings for which all the replayable siblings are replayed, only one otherwise */
const AllEqualSiblingsShare = 0.25;
/** Maximal number of previous siblings scanned when looking for a sibling to replay */
const MaxScannedSiblings = 8;

/**
 * Cheap precondition for computeEqualSiblings to find siblings able to replay a previous one:
 * check if one of the arbitraries may have the same shape as one of the arbitraries preceding it.
 */
function mayHaveEqualSiblings(arbs: Arbitrary<unknown>[]): boolean {
  for (let idx = 1; idx < arbs.length; ++idx) {
    const lastScanned = Math.max(0, idx - MaxScannedSiblings);
    for (let other = idx - 1; other >= lastScanned; --other) {
      if (mayHaveSameShape(arbs[other], arbs[idx])) {
        return true;
      }
    }
  }
  return false;
}

function computeEqualSiblings(arbs: Arbitrary<unknown>[]): EqualSiblings | null {
  const sources: number[] = [];
  const replayable: number[] = [];
  const allRoots: number[] = [];
  const allLastReplays: number[] = [];
  for (let idx = 0; idx !== arbs.length; ++idx) {
    let source = -1;
    const lastScanned = Math.max(0, idx - MaxScannedSiblings);
    for (let other = idx - 1; other >= lastScanned && source === -1; --other) {
      if (haveSameShape(arbs[other], arbs[idx])) {
        source = other;
      }
    }
    sources.push(source);
    // The sibling being replayed may itself be a replay, in such case we replay the same root as it
    const root = source !== -1 && allRoots[source] !== -1 ? allRoots[source] : source;
    allRoots.push(root);
    allLastReplays.push(-1);
    if (source !== -1) {
      replayable.push(idx);
      allLastReplays[root] = idx;
    }
  }
  return replayable.length !== 0 ? { sources, replayable, allRoots, allLastReplays } : null;
}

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

function tupleWrapper<Ts extends unknown[]>(values: Value<Ts[number]>[], jointShrink: boolean): TupleExtendedValue<Ts> {
  let cloneable = false;
  const vs = [] as unknown as Ts & unknown[];
  const ctxs: MarkedTupleContext = [];
  const mapped = [] as ValuesArray<Ts>; // WARNING: Holey array
  for (let idx = 0; idx !== values.length; ++idx) {
    const v = values[idx];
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
  if (jointShrink) {
    Object.defineProperty(ctxs, JointShrinkMarker, { value: true });
  }
  return new Value(vs, ctxs) as TupleExtendedValue<Ts>;
}

/**
 * Shrink together the entries holding equal values.
 * Shrinking them one by one can only break the equality, so failures requiring equal entries would not shrink.
 */
function* tupleShrinkEqualValuesTogether<Ts extends unknown[]>(
  arbs: ArbsArray<Ts>,
  value: Ts,
  safeContext: TupleContext,
): IteratorObject<TupleExtendedValue<Ts>> {
  const groups = groupEqualValues(value);
  for (let groupIdx = 0; groupIdx !== groups.length; ++groupIdx) {
    const group = groups[groupIdx];
    // Each entry relies on its own arbitrary and context: produced values are always legit for their arbitrary
    // and we stop as soon as they stop being equal
    const groupShrinks = group.map((idx) => arbs[idx].shrink(value[idx], safeContext[idx]));
    for (const shrunkGroup of zipWhileEqualValues(groupShrinks)) {
      const values: Value<Ts[number]>[] = [];
      let nextInGroup = 0;
      for (let nestedIdx = 0; nestedIdx !== arbs.length; ++nestedIdx) {
        if (nextInGroup !== group.length && group[nextInGroup] === nestedIdx) {
          values.push(shrunkGroup[nextInGroup++]);
        } else {
          values.push(new Value(cloneIfNeeded(value[nestedIdx]), safeContext[nestedIdx]));
        }
      }
      yield tupleWrapper<Ts>(values, true);
    }
  }
  return undefined;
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
          return new Value(vs, ctxs) as TupleExtendedValue<Ts>;
        }),
      ),
    );
  }
  const jointShrinks = tupleShrinkEqualValuesTogether(arbs, value, safeContext);
  if ((safeContext as MarkedTupleContext)[JointShrinkMarker] === true) {
    // The value has just been reached by shrinking equal entries together: we try to keep going that way first
    return joinAll([jointShrinks, ...shrinks]);
  }
  // Only tried once all the entries have been shrunk one by one without any success
  shrinks.push(jointShrinks);
  return joinAll(shrinks);
}

type ArbsArray<Ts extends unknown[]> = { [K in keyof Ts]: Arbitrary<Ts[K]> };
type ValuesArray<Ts extends unknown[]> = { [K in keyof Ts]?: Value<Ts[K]> };

export class TupleArbitrary<Ts extends unknown[]> extends Arbitrary<Ts> {
  /**
   * Lazily computed on the first biased generation by a cheap check: whether some siblings may have the same shape.
   * Other tuples never select a mode: they cannot have equal siblings.
   */
  private withSimilarSiblings: boolean | undefined;
  /** Lazily computed the first time equal siblings are selected: `null` whenever no sibling can replay another one */
  private equalSiblings: EqualSiblings | null | undefined;
  constructor(readonly arbs: ArbsArray<Ts>) {
    super();
  }
  private generateWithEqualSiblings(
    mrng: Random,
    biasFactor: number,
    equalSiblings: EqualSiblings,
    selector: number,
  ): Value<Ts> {
    const sources = equalSiblings.sources;
    const replayable = equalSiblings.replayable;
    const allRoots = equalSiblings.allRoots;
    const allLastReplays = equalSiblings.allLastReplays;
    // Either all the replayable siblings are replayed or only one of them, the one being selected by selector
    const selectorForOnlyOne = (selector - AllEqualSiblingsShare) / (1 - AllEqualSiblingsShare);
    let onlyReplayed = -1;
    let onlyRoot = -1;
    if (selectorForOnlyOne >= 0) {
      const scaledSelector = selectorForOnlyOne * replayable.length;
      const replayableIndex = Math.min(Math.floor(scaledSelector), replayable.length - 1);
      onlyReplayed = replayable[replayableIndex];
      onlyRoot = sources[onlyReplayed];
      // We mostly replay the closest sibling, from time to time an older one (1 chance over 2 to go one step older)
      let olderSelector = scaledSelector - replayableIndex; // position of the selector within the range of the replayed sibling
      while (sources[onlyRoot] !== -1 && olderSelector >= 0.5) {
        onlyRoot = sources[onlyRoot];
        olderSelector = olderSelector * 2 - 1;
      }
    }
    // A replayed sibling restarts the generation from the state of the random generator used for its root.
    // If their arbitraries are equivalent, they get the same value without being the same instance.
    // Otherwise the replayed sibling still receives a value legit for its own arbitrary.
    const values: Value<Ts[number]>[] = [];
    const snapshots: Random[] = []; // state of the random generator before each replayed root, WARNING: Holey array
    for (let idx = 0; idx !== this.arbs.length; ++idx) {
      const root = onlyReplayed === -1 ? allRoots[idx] : idx === onlyReplayed ? onlyRoot : -1;
      if (root === -1) {
        if (onlyReplayed === -1 ? allLastReplays[idx] !== -1 : idx === onlyRoot) {
          snapshots[idx] = mrng.clone();
        }
        values.push(this.arbs[idx].generate(mrng, biasFactor));
      } else {
        // The last replay consumes the snapshot itself
        const isLastReplay = onlyReplayed !== -1 || allLastReplays[root] === idx;
        values.push(this.arbs[idx].generate(isLastReplay ? snapshots[root] : snapshots[root].clone(), biasFactor));
      }
    }
    return tupleWrapper<Ts>(values, false);
  }
  generate(mrng: Random, biasFactor: number | undefined): Value<Ts> {
    if (biasFactor !== undefined && this.arbs.length > 1) {
      let withSimilarSiblings = this.withSimilarSiblings;
      if (withSimilarSiblings === undefined) {
        withSimilarSiblings = this.withSimilarSiblings = mayHaveEqualSiblings(this.arbs);
      }
      if (withSimilarSiblings) {
        // Rescaled so that the range [0, 1) corresponds to the tuples with equal siblings
        const selector = (nextModeSelector(mrng) * biasFactor) / EqualSiblingsShare;
        if (selector < 1) {
          let equalSiblings = this.equalSiblings;
          if (equalSiblings === undefined) {
            equalSiblings = this.equalSiblings = computeEqualSiblings(this.arbs);
          }
          if (equalSiblings !== null) {
            return this.generateWithEqualSiblings(mrng, biasFactor, equalSiblings, selector);
          }
        }
      }
    }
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
