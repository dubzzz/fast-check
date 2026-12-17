import type { Random } from '../../random/generator/Random.js';
import { cloneIfNeeded, cloneMethod } from '../../check/symbols.js';
import { integer } from '../integer.js';
import { Arbitrary } from '../../check/arbitrary/definition/Arbitrary.js';
import { Value } from '../../check/arbitrary/definition/Value.js';
import type { CustomSetBuilder } from './interfaces/CustomSet.js';
import type { DepthContext, DepthIdentifier } from './helpers/DepthContext.js';
import { getDepthContextFor } from './helpers/DepthContext.js';
import { buildSlicedGenerator } from './helpers/BuildSlicedGenerator.js';
import { nil } from '../../utils/iterator.js';

type ArrayArbitraryContext = {
  shrunkOnce: boolean;
  /** Context of the integer arbitrary for the number of items following the startIndex first ones */
  lengthContext: unknown;
  itemsContexts: unknown[];
  /** Index at which the shrink that produced this value happened, the next shrinks resume from it (see shrinkImpl) */
  startIndex: number;
  /**
   * The shrink that produced this value replaced the item at startIndex, it did not drop items starting there.
   * The drops starting at startIndex tried before it (the ones of lengthContext, all of them when undefined) all drop
   * the replaced item: they give the very same arrays as before
   */
  itemShrunk: boolean;
};

/** Drop of the items following the depth first ones, down to lengthValue.value items, already tried before */
type PostponedLengthShrink = [depth: number, lengthValue: Value<number>];

function biasedMaxLength(minLength: number, maxLength: number): number {
  if (minLength === maxLength) {
    return minLength;
  }
  return minLength + Math.floor(Math.log(maxLength - minLength) / Math.log(2));
}

/** Check whether items is value without its item at removedIndex (items being compared with Object.is) */
function isSameAsWithoutItem<T>(items: T[], value: T[], removedIndex: number): boolean {
  if (items.length !== value.length - 1) {
    return false;
  }
  for (let index = 0; index !== items.length; ++index) {
    if (!Object.is(items[index], value[index < removedIndex ? index : index + 1])) {
      return false;
    }
  }
  return true;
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
  ): Value<T>[] {
    let numSkippedInRow = 0;
    const s = setBuilder();
    const slicedGenerator = buildSlicedGenerator(this.arb, mrng, this.customSlices, biasFactorItems);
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
  ): Value<T>[] {
    const depthImpact = N - this.cachedBiasedMaxLength; // no depth impact for biased lengths
    if (depthImpact <= 0) {
      return this.generateNItemsNoDuplicates(setBuilder, N, mrng, biasFactorItems);
    }
    this.depthContext.depth += depthImpact; // increase depth
    try {
      return this.generateNItemsNoDuplicates(setBuilder, N, mrng, biasFactorItems);
    } finally {
      this.depthContext.depth -= depthImpact; // decrease depth (reset depth)
    }
  }

  private generateNItems(N: number, mrng: Random, biasFactorItems: number | undefined): Value<T>[] {
    const items: Value<T>[] = [];
    const slicedGenerator = buildSlicedGenerator(this.arb, mrng, this.customSlices, biasFactorItems);
    slicedGenerator.attemptExact(N);
    for (let index = 0; index !== N; ++index) {
      const current = slicedGenerator.next();
      items.push(current);
    }
    return items;
  }

  private safeGenerateNItems(N: number, mrng: Random, biasFactorItems: number | undefined): Value<T>[] {
    const depthImpact = N - this.cachedBiasedMaxLength; // no depth impact for biased lengths
    if (depthImpact <= 0) {
      return this.generateNItems(N, mrng, biasFactorItems);
    }
    this.depthContext.depth += depthImpact; // increase depth
    try {
      return this.generateNItems(N, mrng, biasFactorItems);
    } finally {
      this.depthContext.depth -= depthImpact; // decrease depth (reset depth)
    }
  }

  private wrapper(
    itemsRaw: Value<T>[],
    shrunkOnce: boolean,
    itemsRawLengthContext: unknown,
    startIndex: number,
    itemShrunk: boolean,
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
      // items dropped by preFilter change the length: what we know about the drops tried before does not apply anymore
      itemShrunk: itemShrunk && itemsRaw.length === items.length,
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

  generate(mrng: Random, biasFactor: number | undefined): Value<T[]> {
    let targetSize: number;
    let biasFactorItems: number | undefined;
    const depthBenefit = this.computeDepthBenefit();
    if (depthBenefit > 0 && mrng.nextInt(0, depthBenefit) !== 0) {
      // The deeper we are, the higher the chances to generate an array with the minimal accepted length
      targetSize = this.minLength;
      biasFactorItems = biasFactor;
    } else if (biasFactor === undefined) {
      // We don't bias anything
      targetSize = this.lengthArb.generate(mrng, undefined).value;
    }
    // We directly forward bias to items whenever no bias applicable onto length
    else if (this.minLength === this.maxGeneratedLength) {
      // We only apply bias on items
      targetSize = this.lengthArb.generate(mrng, undefined).value;
      biasFactorItems = biasFactor;
      // oxlint-disable-next-line no-dupe-else-if
    } else if (mrng.nextInt(1, biasFactor) !== 1) {
      // We don't bias anything
      targetSize = this.lengthArb.generate(mrng, undefined).value;
    }
    // We apply bias (1 chance over biasFactor)
    else if (mrng.nextInt(1, biasFactor) !== 1) {
      // We only apply bias on items ((biasFactor-1) chances over biasFactor²)
      targetSize = this.lengthArb.generate(mrng, undefined).value;
      biasFactorItems = biasFactor;
    }
    // We apply bias for both items and length (1 chance over biasFactor²)
    else {
      const maxBiasedLength = this.cachedBiasedMaxLength;
      const targetSizeValue = integer({ min: this.minLength, max: maxBiasedLength }).generate(mrng, undefined);
      targetSize = targetSizeValue.value;
      biasFactorItems = biasFactor;
    }

    const items =
      this.setBuilder !== undefined
        ? this.safeGenerateNItemsNoDuplicates(this.setBuilder, targetSize, mrng, biasFactorItems)
        : this.safeGenerateNItems(targetSize, mrng, biasFactorItems);
    return this.wrapper(items, false, undefined, 0, false);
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

  /** Shrunk value made of the depth first items of value followed by its lengthValue.value last ones */
  private droppingShrink(value: T[], itemsContexts: unknown[], depth: number, lengthValue: Value<number>): Value<T[]> {
    const items: Value<T>[] = [];
    for (let index = 0; index !== depth; ++index) {
      items.push(new Value(cloneIfNeeded(value[index]), itemsContexts[index]));
    }
    for (let index = value.length - lengthValue.value; index !== value.length; ++index) {
      items.push(new Value(cloneIfNeeded(value[index]), itemsContexts[index]));
    }
    // integer context for value lengthValue.value (the length of what follows the depth first items)
    return this.wrapper(items, true, lengthValue.context, depth, false);
  }

  /** Shrunk value made of value with its item at index replaced by shrunkItem */
  private itemShrink(
    value: T[],
    itemsContexts: unknown[],
    index: number,
    shrunkItem: Value<T>,
    triedLengthContext: unknown,
  ): Value<T[]> {
    const items: Value<T>[] = [];
    for (let otherIndex = 0; otherIndex !== value.length; ++otherIndex) {
      items.push(
        otherIndex === index ? shrunkItem : new Value(cloneIfNeeded(value[otherIndex]), itemsContexts[otherIndex]),
      );
    }
    return this.wrapper(items, true, triedLengthContext, index, true);
  }

  /**
   * Shrinks keeping the depth first items of value unchanged: drop some of the items following them, then shrink the
   * item at index depth. Drops already tried on a previous value are postponed for the end of the stream.
   */
  private *shrinkAt(
    value: T[],
    context: ArrayArbitraryContext,
    depth: number,
    removedCountsPerDepth: (Set<number> | undefined)[],
    postponed: PostponedLengthShrink[],
  ): IteratorObject<Value<T[]>> {
    const remainingLength = value.length - depth;
    const isStartIndex = depth === context.startIndex;
    // When the previous shrink dropped items starting at depth, we continue the bisection of the length it started
    const lengthContext = isStartIndex && !context.itemShrunk ? context.lengthContext : undefined;
    if (remainingLength > this.minLength) {
      let lengthShrinks = this.lengthArb.shrink(remainingLength, lengthContext);
      if (depth === 0 && context.shrunkOnce && lengthContext === undefined && remainingLength > this.minLength + 1) {
        // in case we already shrunk once but don't have any dedicated context to help the shrinker, we drop the first item
        // except if reached we have the minimal size +1, in that case we apply a last chance try policy
        lengthShrinks = lengthShrinks.drop(1);
      }
      // Drops that already have been tried on a previous value with the very same items, they will not make the
      // predicate fail unless something outside of the array changed since then (another entry of a tuple...):
      // - the ones tried at startIndex before shrinking its item, they do not involve it
      const triedBeforeItemShrink = isStartIndex && context.itemShrunk;
      const triedLengths =
        triedBeforeItemShrink && context.lengthContext !== undefined
          ? new Set(this.lengthArb.shrink(remainingLength, context.lengthContext).map((v) => v.value))
          : undefined;
      // - the one re-issued by the "last chance try" of the integer arbitrary, we got lengthContext from it
      //   (except for the minimal length at depth 0: it may be the first drop we did not try, see above)
      const triedLastChance =
        lengthContext !== undefined &&
        remainingLength === (lengthContext as number) + 1 &&
        (depth !== 0 || this.minLength === 0 || lengthContext !== this.minLength);
      // - the one only keeping the depth first items, tried when we first went through depth: they did not change since
      const triedKeepingNone =
        depth !== 0 && depth <= context.startIndex && this.minLength === 0 && lengthContext === undefined;
      // Dropping N items at depth or at depth-1 gives the same array whenever value[depth-1] and value[depth-1+N] are
      // equal (same for depth+1): no need to try it twice if the neighbour depth already went through it
      const removedCounts = new Set<number>();
      removedCountsPerDepth[depth] = removedCounts;
      const previousRemovedCounts = depth !== 0 ? removedCountsPerDepth[depth - 1] : undefined;
      const nextRemovedCounts = removedCountsPerDepth[depth + 1];
      for (const lengthValue of lengthShrinks) {
        const removedCount = remainingLength - lengthValue.value;
        removedCounts.add(removedCount);
        if (
          (previousRemovedCounts !== undefined &&
            previousRemovedCounts.has(removedCount) &&
            Object.is(value[depth - 1], value[depth - 1 + removedCount])) ||
          (nextRemovedCounts !== undefined &&
            nextRemovedCounts.has(removedCount) &&
            Object.is(value[depth], value[depth + removedCount]))
        ) {
          continue;
        }
        if (
          (triedBeforeItemShrink && (triedLengths === undefined || triedLengths.has(lengthValue.value))) ||
          triedLastChance ||
          (triedKeepingNone && lengthValue.value === 0)
        ) {
          postponed.push([depth, lengthValue]);
          continue;
        }
        yield this.droppingShrink(value, context.itemsContexts, depth, lengthValue);
      }
    }
    // With set constraints, an item shrunk into a duplicate gets dropped by preFilter: we may get value without the item
    // at depth, which is also one of the drops at depth (when the length allows it)
    const mayBeSameAsDrop = this.setBuilder !== undefined && remainingLength > this.minLength;
    for (const shrunkItem of this.arb.shrink(value[depth], context.itemsContexts[depth])) {
      // lengthContext tells which drops at depth have been tried before this shrink (all of them when undefined)
      const shrunk = this.itemShrink(value, context.itemsContexts, depth, shrunkItem, lengthContext);
      if (mayBeSameAsDrop && isSameAsWithoutItem(shrunk.value_, value, depth)) {
        continue;
      }
      yield shrunk;
    }
    return undefined;
  }

  /**
   * Shrinks of value, depth by depth (see shrinkAt), resuming at the depth of the shrink that produced value.
   *
   * Starting again from the first item after each successful shrink would re-try all the shrinks of the items before
   * it, many of them giving the very values that already did not make the predicate fail. Instead, we go back to these
   * items once done with the ones after them (first, when items have just been dropped): they may shrink further given
   * what happened after them.
   */
  private *shrinkImpl(value: T[], context: ArrayArbitraryContext): IteratorObject<Value<T[]>> {
    const startIndex = context.startIndex;
    const removedCountsPerDepth: (Set<number> | undefined)[] = [];
    const postponed: PostponedLengthShrink[] = [];
    // Items have just been dropped: the ones before them may be linked to what follows (indexes, sizes...),
    // we give them a chance right now instead of waiting for the end
    const rescanFirst = startIndex !== 0 && !context.itemShrunk;
    if (rescanFirst) {
      for (let depth = 0; depth < startIndex && depth < value.length; ++depth) {
        yield* this.shrinkAt(value, context, depth, removedCountsPerDepth, postponed);
      }
    }
    for (let depth = startIndex; depth < value.length; ++depth) {
      yield* this.shrinkAt(value, context, depth, removedCountsPerDepth, postponed);
    }
    if (value.length === this.minLength) {
      // Arrays that cannot get shorter never go back to the items before startIndex
      return undefined;
    }
    if (!rescanFirst) {
      for (let depth = 0; depth < startIndex && depth < value.length; ++depth) {
        yield* this.shrinkAt(value, context, depth, removedCountsPerDepth, postponed);
      }
    }
    // Last chance for the drops already tried before, in case something outside of the array changed since then
    for (const [depth, lengthValue] of postponed) {
      yield this.droppingShrink(value, context.itemsContexts, depth, lengthValue);
    }
    return undefined;
  }

  shrink(value: T[], context?: unknown): IteratorObject<Value<T[]>> {
    if (value.length === 0) {
      return nil;
    }

    const safeContext: ArrayArbitraryContext =
      context !== undefined
        ? (context as ArrayArbitraryContext)
        : { shrunkOnce: false, lengthContext: undefined, itemsContexts: [], startIndex: 0, itemShrunk: false };

    return this.shrinkImpl(value, safeContext);
  }
}
