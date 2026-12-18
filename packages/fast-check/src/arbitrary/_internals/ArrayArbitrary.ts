import type { Random } from '../../random/generator/Random.js';
import { cloneIfNeeded, cloneMethod } from '../../check/symbols.js';
import { integer } from '../integer.js';
import { makeLazy } from '../../utils/iterator.js';
import { Arbitrary } from '../../check/arbitrary/definition/Arbitrary.js';
import { Value } from '../../check/arbitrary/definition/Value.js';
import type { CustomSetBuilder } from './interfaces/CustomSet.js';
import type { DepthContext, DepthIdentifier } from './helpers/DepthContext.js';
import { getDepthContextFor } from './helpers/DepthContext.js';
import { buildSlicedGenerator } from './helpers/BuildSlicedGenerator.js';
import { groupEqualValues, zipWhileEqualValues } from './helpers/EqualValues.js';
import { nextModeSelector } from './helpers/ModeSelector.js';
import { joinAll, nil } from '../../utils/iterator.js';

type ArrayArbitraryContext = {
  shrunkOnce: boolean;
  lengthContext: unknown;
  itemsContexts: unknown[];
  startIndex: number;
  /** Produced by shrinking equal items together: the next shrinks start by trying it again */
  jointShrink: boolean;
};

/**
 * Share of the arrays with biased items in which some items are duplicates of other ones.
 * Kept low enough so that properties excluding duplicates with fc.pre (instead of relying on uniqueArray) only reject
 * a small share of their runs.
 */
const DuplicatesShare = 0.17;
/** Upper bound for the share of the arrays with duplicates made of equal items only */
const MaxAllEqualShare = 0.6;
/**
 * Average number of independently generated items an array with duplicates can lose to the "all equal" flavor.
 * An array made of equal items only holds one independently generated item instead of its length, so the share of
 * the arrays made of equal items decreases with their length: AllEqualCost / (length - 1), capped by MaxAllEqualShare.
 */
const AllEqualCost = 1.5;
/** Number of duplicates asking for an array made of equal items only */
const AllEqualItems = -1;
/**
 * Minimal room given to the duplicates on top of the independent items: an array of N independent items gets up to
 * max(N - 1, MinDuplicatesRoom) duplicates (as long as maxGeneratedLength allows it), so that arrays with few
 * independent items can be made of few distinct values repeated several times
 */
const MinDuplicatesRoom = 6;

/**
 * Check whether a generated value can be reused as-is for several items: a primitive value not requiring any clone.
 * Reusing it gives exactly the value a replay of its generation would give, without being an aliasing issue.
 */
function isReusableValue(v: Value<unknown>): boolean {
  if (v.hasToBeCloned) {
    return false;
  }
  const value = v.value_;
  return (typeof value !== 'object' && typeof value !== 'function') || value === null;
}

function biasedMaxLength(minLength: number, maxLength: number): number {
  if (minLength === maxLength) {
    return minLength;
  }
  return minLength + Math.floor(Math.log(maxLength - minLength) / Math.log(2));
}

export class ArrayArbitrary<T> extends Arbitrary<T[]> {
  readonly lengthArb: Arbitrary<number>;
  readonly depthContext: DepthContext;
  private readonly cachedBiasedMaxLength: number;

  constructor(
    readonly arb: Arbitrary<T>,
    readonly minLength: number,
    readonly maxGeneratedLength: number,
    readonly maxLength: number,
    depthIdentifier: DepthIdentifier | string | undefined,
    readonly depthBias: number,
    // Whenever passing a isEqual to ArrayArbitrary, you also have to filter
    // it's output just in case produced values are too small (below minLength)
    readonly setBuilder: CustomSetBuilder<Value<T>> | undefined,
    readonly customSlices: T[][],
  ) {
    super();
    this.lengthArb = integer({ min: minLength, max: maxGeneratedLength });
    this.depthContext = getDepthContextFor(depthIdentifier);
    this.cachedBiasedMaxLength = biasedMaxLength(minLength, maxGeneratedLength);
  }

  private preFilter(tab: Value<T>[]): Value<T>[] {
    if (this.setBuilder === undefined) {
      return tab;
    }
    const s = this.setBuilder();
    for (let index = 0; index !== tab.length; ++index) {
      s.tryAdd(tab[index]);
    }
    return s.getData();
  }

  private static makeItCloneable<T>(vs: T[], shrinkables: Value<T>[]) {
    (vs as any)[cloneMethod] = () => {
      const cloned: T[] = [];
      for (let idx = 0; idx !== shrinkables.length; ++idx) {
        cloned.push(shrinkables[idx].value); // push potentially cloned values
      }
      this.makeItCloneable(cloned, shrinkables);
      return cloned;
    };
    return vs;
  }

  private generateNItemsNoDuplicates(
    setBuilder: CustomSetBuilder<Value<T>>,
    N: number,
    mrng: Random,
    biasFactorItems: number | undefined,
    slicesSelected: boolean,
  ): Value<T>[] {
    let numSkippedInRow = 0;
    const s = setBuilder();
    const slicedGenerator = buildSlicedGenerator(this.arb, mrng, this.customSlices, biasFactorItems, slicesSelected);
    // Try to append into items up to the target size
    // We may reject some items as they are already part of the set
    // so we need to retry and generate other ones. In order to prevent infinite loop,
    // we accept a max of maxGeneratedLength consecutive failures. This circuit breaker may cause
    // generated to be smaller than the minimal accepted one.
    while (s.size() < N && numSkippedInRow < this.maxGeneratedLength) {
      const current = slicedGenerator.next();
      if (s.tryAdd(current)) {
        numSkippedInRow = 0;
      } else {
        numSkippedInRow += 1;
      }
    }
    return s.getData();
  }

  private safeGenerateNItemsNoDuplicates(
    setBuilder: CustomSetBuilder<Value<T>>,
    N: number,
    mrng: Random,
    biasFactorItems: number | undefined,
    slicesSelected: boolean,
  ): Value<T>[] {
    const depthImpact = N - this.cachedBiasedMaxLength; // no depth impact for biased lengths
    if (depthImpact <= 0) {
      return this.generateNItemsNoDuplicates(setBuilder, N, mrng, biasFactorItems, slicesSelected);
    }
    this.depthContext.depth += depthImpact; // increase depth
    try {
      return this.generateNItemsNoDuplicates(setBuilder, N, mrng, biasFactorItems, slicesSelected);
    } finally {
      this.depthContext.depth -= depthImpact; // decrease depth (reset depth)
    }
  }

  /**
   * Generate N items, numDuplicates of them being duplicates of other ones.
   * Duplicates are spread uniformly among the items (the first one excepted) and each of them duplicates either the
   * item just before it or any of the items before it (1 chance over 2 each).
   */
  private generateNItemsWithDuplicates(
    N: number,
    mrng: Random,
    biasFactorItems: number | undefined,
    numDuplicates: number,
  ): Value<T>[] {
    if (numDuplicates === AllEqualItems) {
      return this.generateNEqualItems(N, mrng, biasFactorItems);
    }
    // First, we plan which items will be duplicates and from which item: the source (always a non-duplicated item)
    const sources: number[] = [-1];
    const numReplays: number[] = [0];
    let remainingDuplicates = numDuplicates;
    for (let index = 1; index !== N; ++index) {
      let source = -1;
      if (remainingDuplicates !== 0) {
        // Selection sampling: exactly numDuplicates items are duplicates, any subset of items being equally likely
        const duplicateProbability = remainingDuplicates / (N - index);
        const itemSelector = mrng.nextInt(0, 0x3fffffff) / 0x40000000;
        if (itemSelector < duplicateProbability) {
          --remainingDuplicates;
          // Position of the selector in its range rescaled to [0, 1): duplicates of the previous item
          // for the first half of the range, duplicates of any of the previous items for the second half
          const sourceSelector = itemSelector / duplicateProbability;
          source =
            sourceSelector < 0.5 ? index - 1 : Math.min(Math.floor((sourceSelector - 0.5) * 2 * index), index - 1);
          if (sources[source] !== -1) {
            source = sources[source]; // the source is itself a duplicate
          }
          ++numReplays[source];
        }
      }
      sources.push(source);
      numReplays.push(0);
    }
    // Then, we generate the items: a duplicate replays the generation of its source from the same state of the
    // random generator, it results into the same value without being the same instance
    const items: Value<T>[] = [];
    const snapshots: Random[] = []; // state of the random generator before each duplicated item, WARNING: Holey array
    for (let index = 0; index !== N; ++index) {
      const source = sources[index];
      if (source === -1) {
        if (numReplays[index] !== 0) {
          snapshots[index] = mrng.clone();
        }
        items.push(this.arb.generate(mrng, biasFactorItems));
      } else if (isReusableValue(items[source])) {
        items.push(items[source]);
      } else {
        // The last duplicate consumes the snapshot itself
        const snapshot = --numReplays[source] === 0 ? snapshots[source] : snapshots[source].clone();
        items.push(this.arb.generate(snapshot, biasFactorItems));
      }
    }
    return items;
  }

  private generateNEqualItems(N: number, mrng: Random, biasFactorItems: number | undefined): Value<T>[] {
    const snapshot = mrng.clone();
    const first = this.arb.generate(mrng, biasFactorItems);
    const items: Value<T>[] = [first];
    if (isReusableValue(first)) {
      for (let index = 1; index !== N; ++index) {
        items.push(first);
      }
      return items;
    }
    // Each item replays the generation of the first one from the same state of the random generator:
    // it results into the same value without being the same instance. The last one consumes the snapshot itself.
    for (let index = 1; index !== N; ++index) {
      items.push(this.arb.generate(index !== N - 1 ? snapshot.clone() : snapshot, biasFactorItems));
    }
    return items;
  }

  private generateNItems(
    N: number,
    mrng: Random,
    biasFactorItems: number | undefined,
    slicesSelected: boolean,
    numDuplicates: number,
  ): Value<T>[] {
    if (numDuplicates !== 0) {
      return this.generateNItemsWithDuplicates(N, mrng, biasFactorItems, numDuplicates);
    }
    const items: Value<T>[] = [];
    const slicedGenerator = buildSlicedGenerator(this.arb, mrng, this.customSlices, biasFactorItems, slicesSelected);
    slicedGenerator.attemptExact(N);
    for (let index = 0; index !== N; ++index) {
      const current = slicedGenerator.next();
      items.push(current);
    }
    return items;
  }

  private safeGenerateNItems(
    N: number,
    mrng: Random,
    biasFactorItems: number | undefined,
    slicesSelected: boolean,
    numDuplicates: number,
  ): Value<T>[] {
    const depthImpact = N - this.cachedBiasedMaxLength; // no depth impact for biased lengths
    if (depthImpact <= 0) {
      return this.generateNItems(N, mrng, biasFactorItems, slicesSelected, numDuplicates);
    }
    this.depthContext.depth += depthImpact; // increase depth
    try {
      return this.generateNItems(N, mrng, biasFactorItems, slicesSelected, numDuplicates);
    } finally {
      this.depthContext.depth -= depthImpact; // decrease depth (reset depth)
    }
  }

  private wrapper(
    itemsRaw: Value<T>[],
    shrunkOnce: boolean,
    itemsRawLengthContext: unknown,
    startIndex: number,
    jointShrink: boolean,
  ): Value<T[]> {
    // We need to explicitly apply filtering on shrink items
    // has they might have duplicates (on non shrunk it is not the case by construct)
    const items = shrunkOnce ? this.preFilter(itemsRaw) : itemsRaw;
    let cloneable = false;
    const vs: T[] = [];
    const itemsContexts: unknown[] = [];
    for (let idx = 0; idx !== items.length; ++idx) {
      const s = items[idx];
      cloneable = cloneable || s.hasToBeCloned;
      vs.push(s.value);
      itemsContexts.push(s.context);
    }
    if (cloneable) {
      ArrayArbitrary.makeItCloneable(vs, items);
    }
    const context: ArrayArbitraryContext = {
      shrunkOnce,
      lengthContext:
        itemsRaw.length === items.length && itemsRawLengthContext !== undefined
          ? itemsRawLengthContext // items and itemsRaw have the same length context is applicable
          : undefined,
      itemsContexts,
      startIndex,
      jointShrink,
    };
    return new Value(vs, context);
  }

  private computeDepthBenefit(): number {
    const depth = this.depthContext.depth;
    if (depth <= 0 || this.depthBias <= 0) {
      return 0;
    }
    const depthBenefit = Math.floor(Math.pow(1 + this.depthBias, depth)) - 1;
    return Math.min(depthBenefit, Number.MAX_SAFE_INTEGER);
  }

  private generateWithUnbiasedItems(targetSize: number, mrng: Random): Value<T[]> {
    const items =
      this.setBuilder !== undefined
        ? this.safeGenerateNItemsNoDuplicates(this.setBuilder, targetSize, mrng, undefined, false)
        : this.safeGenerateNItems(targetSize, mrng, undefined, false, 0);
    return this.wrapper(items, false, undefined, 0, false);
  }

  /**
   * Generate an array with biased items, the flavor of its items (regular, slices or duplicates) derives from
   * itemsSelector, uniform in [0, 1): duplicates for the range [0, duplicatesShare), slices for the last 1 / biasFactor
   * of the range, regular biased items otherwise. Slices and duplicates are never selected together: duplicates would
   * break the slices.
   */
  private generateWithBiasedItems(
    targetSize: number,
    mrng: Random,
    biasFactor: number,
    itemsSelector: number,
    duplicatesShare: number,
  ): Value<T[]> {
    if (this.setBuilder !== undefined) {
      const slicesSelected = itemsSelector >= 1 - 1 / biasFactor;
      const items = this.safeGenerateNItemsNoDuplicates(this.setBuilder, targetSize, mrng, biasFactor, slicesSelected);
      return this.wrapper(items, false, undefined, 0, false);
    }
    if (!(itemsSelector < duplicatesShare) || targetSize < 2) {
      const slicesSelected = itemsSelector >= 1 - 1 / biasFactor;
      const items = this.safeGenerateNItems(targetSize, mrng, biasFactor, slicesSelected, 0);
      return this.wrapper(items, false, undefined, 0, false);
    }
    // Position of the selector within the range of the arrays with duplicates, rescaled to [0, 1):
    // - the lowest positions lead to arrays only made of equal items, the longer the array the smaller the range,
    // - the other ones lead to arrays made of targetSize independent items plus some duplicates of them
    //   (as long as the length allows it), the higher the position the more duplicates.
    const duplicatesSelector = itemsSelector / duplicatesShare;
    const allEqualShare = targetSize > 2 ? Math.min(MaxAllEqualShare, AllEqualCost / (targetSize - 1)) : 0;
    if (duplicatesSelector < allEqualShare) {
      const items = this.safeGenerateNItems(targetSize, mrng, biasFactor, false, AllEqualItems);
      return this.wrapper(items, false, undefined, 0, false);
    }
    const densitySelector = (duplicatesSelector - allEqualShare) / (1 - allEqualShare);
    const duplicatesRoom = Math.max(targetSize - 1, MinDuplicatesRoom);
    const wantedDuplicates = 1 + Math.floor(densitySelector * densitySelector * duplicatesRoom);
    const length = Math.min(targetSize + wantedDuplicates, this.maxGeneratedLength);
    const items = this.safeGenerateNItems(length, mrng, biasFactor, false, Math.min(wantedDuplicates, length - 1));
    return this.wrapper(items, false, undefined, 0, false);
  }

  /** Generate an array whose items are always biased, whatever the outcome of the mode selector */
  private generateWithAlwaysBiasedItems(targetSize: number, mrng: Random, biasFactor: number): Value<T[]> {
    if (this.customSlices.length === 0 && (this.setBuilder !== undefined || targetSize < 2)) {
      // Neither slices nor duplicates can be selected: regular biased items, no need for a mode selector
      const items =
        this.setBuilder !== undefined
          ? this.safeGenerateNItemsNoDuplicates(this.setBuilder, targetSize, mrng, biasFactor, false)
          : this.safeGenerateNItems(targetSize, mrng, biasFactor, false, 0);
      return this.wrapper(items, false, undefined, 0, false);
    }
    // We keep the share of arrays with duplicates per run aligned with the one of the other arrays
    const duplicatesShare = DuplicatesShare / biasFactor;
    return this.generateWithBiasedItems(targetSize, mrng, biasFactor, nextModeSelector(mrng), duplicatesShare);
  }

  generate(mrng: Random, biasFactor: number | undefined): Value<T[]> {
    const depthBenefit = this.computeDepthBenefit();
    if (depthBenefit > 0 && mrng.nextInt(0, depthBenefit) !== 0) {
      // The deeper we are, the higher the chances to generate an array with the minimal accepted length
      return biasFactor !== undefined
        ? this.generateWithAlwaysBiasedItems(this.minLength, mrng, biasFactor)
        : this.generateWithUnbiasedItems(this.minLength, mrng);
    }
    if (biasFactor === undefined) {
      // We don't bias anything
      return this.generateWithUnbiasedItems(this.lengthArb.generate(mrng, undefined).value, mrng);
    }
    if (this.minLength === this.maxGeneratedLength) {
      // We directly forward bias to items whenever no bias applicable onto length
      return this.generateWithAlwaysBiasedItems(this.lengthArb.generate(mrng, undefined).value, mrng, biasFactor);
    }
    // Rescaled so that the range [0, 1) corresponds to the arrays being biased (1 chance over biasFactor)
    const selector = nextModeSelector(mrng) * biasFactor;
    if (!(selector < 1)) {
      // We don't bias anything
      return this.generateWithUnbiasedItems(this.lengthArb.generate(mrng, undefined).value, mrng);
    }
    // Rescaled so that the range [0, 1) corresponds to the arrays being biased for both items and length
    const lengthSelector = selector * biasFactor;
    if (lengthSelector < 1) {
      // We apply bias for both items and length (1 chance over biasFactor²)
      const maxBiasedLength = this.cachedBiasedMaxLength;
      const targetSizeValue = integer({ min: this.minLength, max: maxBiasedLength }).generate(mrng, undefined);
      return this.generateWithBiasedItems(targetSizeValue.value, mrng, biasFactor, lengthSelector, DuplicatesShare);
    }
    // We only apply bias on items ((biasFactor-1) chances over biasFactor²)
    const targetSize = this.lengthArb.generate(mrng, undefined).value;
    const itemsSelector = (lengthSelector - 1) / (biasFactor - 1);
    return this.generateWithBiasedItems(targetSize, mrng, biasFactor, itemsSelector, DuplicatesShare);
  }

  canShrinkWithoutContext(value: unknown): value is T[] {
    if (!Array.isArray(value) || this.minLength > value.length || value.length > this.maxLength) {
      return false;
    }
    for (let index = 0; index !== value.length; ++index) {
      if (!(index in value)) {
        // sparse array cannot be produced by this instance
        return false;
      }
      if (!this.arb.canShrinkWithoutContext(value[index])) {
        // item at index cannot be produced by our arbitrary
        return false;
      }
    }
    // `preFilter` only drops items, it does not reorder them or add some more
    // if calling it with `value` results into a smaller array it means that the value was not generated by this instance
    const filtered = this.preFilter(value.map((item) => new Value(item, undefined)));
    return filtered.length === value.length;
  }

  private shrinkItemByItem(
    value: T[],
    safeContext: ArrayArbitraryContext,
    endIndex: number,
  ): IteratorObject<[Value<T>[], unknown, number]> {
    const shrinks: IteratorObject<[Value<T>[], unknown, number]>[] = [];
    for (let index = safeContext.startIndex; index < endIndex; ++index) {
      shrinks.push(
        makeLazy(() =>
          this.arb.shrink(value[index], safeContext.itemsContexts[index]).map((v): [Value<T>[], undefined, number] => {
            const beforeCurrent = value
              .slice(0, index)
              .map((v, i) => new Value(cloneIfNeeded(v), safeContext.itemsContexts[i]));
            const afterCurrent = value
              .slice(index + 1)
              .map((v, i) => new Value(cloneIfNeeded(v), safeContext.itemsContexts[i + index + 1]));
            return [
              [...beforeCurrent, v, ...afterCurrent],
              undefined, // no length context
              index, // avoid shrinking entries before index in sub-shrinks
            ];
          }),
        ),
      );
    }
    return joinAll(shrinks);
  }

  private shrinkImpl(value: T[], context?: unknown): IteratorObject<[Value<T>[], unknown, number]> {
    if (value.length === 0) {
      return nil;
    }

    const safeContext: ArrayArbitraryContext =
      context !== undefined
        ? (context as ArrayArbitraryContext)
        : { shrunkOnce: false, lengthContext: undefined, itemsContexts: [], startIndex: 0, jointShrink: false };

    return joinAll([
      this.lengthArb
        .shrink(
          value.length,
          // lengthContext is a context returned by a previous call to the integer
          // arbitrary and the integer value items.length.
          safeContext.lengthContext,
        )
        // in case we already shrunk once but don't have any dedicated context to help the shrinker, we drop the first item
        // except if reached we have the minimal size +1, in that case we apply a last chance try policy
        .drop(
          safeContext.shrunkOnce && safeContext.lengthContext === undefined && value.length > this.minLength + 1
            ? 1
            : 0,
        )
        .map((lengthValue): [Value<T>[], unknown, number] => {
          const sliceStart = value.length - lengthValue.value;
          return [
            value
              .slice(sliceStart)
              .map((v, index) => new Value(cloneIfNeeded(v), safeContext.itemsContexts[index + sliceStart])), // array of length lengthValue.value
            lengthValue.context, // integer context for value lengthValue.value (the length)
            0,
          ];
        }),
      // Length context value will be set to undefined for remaining shrinking values
      // as they are outside of our shrinking process focused on items.length.
      // None of our computed contexts will apply for them.
      makeLazy(() =>
        value.length > this.minLength
          ? this.shrinkItemByItem(value, safeContext, 1)
          : this.shrinkItemByItem(value, safeContext, value.length),
      ),
      value.length > this.minLength
        ? makeLazy(() => {
            // We pass itemsLengthContext=undefined to next shrinker to start shrinking
            // without any assumptions on the current state (we never explored that one)
            const subContext: ArrayArbitraryContext = {
              shrunkOnce: false,
              lengthContext: undefined,
              itemsContexts: safeContext.itemsContexts.slice(1),
              startIndex: 0,
              jointShrink: false,
            };
            return this.shrinkImpl(value.slice(1), subContext)
              .filter((v) => this.minLength <= v[0].length + 1)
              .map((v): [Value<T>[], unknown, number] => {
                return [[new Value(cloneIfNeeded(value[0]), safeContext.itemsContexts[0]), ...v[0]], undefined, 0];
              });
          })
        : nil,
    ]);
  }

  /**
   * Shrink together the items being equal.
   * Shrinking them one by one can only break the equality, so failures requiring duplicates would not shrink.
   */
  private *shrinkEqualItemsTogether(value: T[], context?: unknown): IteratorObject<Value<T[]>> {
    if (this.setBuilder !== undefined || value.length < 2) {
      return undefined;
    }
    const itemsContexts = context !== undefined ? (context as ArrayArbitraryContext).itemsContexts : [];
    const groups = groupEqualValues(value);
    for (let groupIdx = 0; groupIdx !== groups.length; ++groupIdx) {
      const group = groups[groupIdx];
      // Each item relies on its own context and we stop as soon as the shrunk items stop being equal
      const groupShrinks = group.map((index) => this.arb.shrink(value[index], itemsContexts[index]));
      for (const shrunkGroup of zipWhileEqualValues(groupShrinks)) {
        const items: Value<T>[] = [];
        let nextInGroup = 0;
        for (let index = 0; index !== value.length; ++index) {
          if (nextInGroup !== group.length && group[nextInGroup] === index) {
            items.push(shrunkGroup[nextInGroup++]);
          } else {
            items.push(new Value(cloneIfNeeded(value[index]), itemsContexts[index]));
          }
        }
        yield this.wrapper(items, true, undefined, 0, true);
      }
    }
    return undefined;
  }

  shrink(value: T[], context?: unknown): IteratorObject<Value<T[]>> {
    const shrinks = this.shrinkImpl(value, context).map((contextualValue) =>
      this.wrapper(contextualValue[0], true, contextualValue[1], contextualValue[2], false),
    );
    if (context !== undefined && (context as ArrayArbitraryContext).jointShrink) {
      // The value has just been reached by shrinking equal items together: we try to keep going that way first
      return joinAll([this.shrinkEqualItemsTogether(value, context), shrinks]);
    }
    // Only tried once all the other ways to shrink have been tried without any success
    return joinAll([shrinks, this.shrinkEqualItemsTogether(value, context)]);
  }
}
