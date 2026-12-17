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
import { joinAll, nil } from '../../utils/iterator.js';

type ArrayArbitraryContext = {
  shrunkOnce: boolean;
  lengthContext: unknown;
  itemsContexts: unknown[];
  startIndex: number;
};

type ShrinkCandidate<T> = [
  items: Value<T>[],
  lengthContext: unknown,
  startIndex: number,
  shrunkItemIndex: number | undefined, // undefined when the candidate removes items
];

/** Length shrinks proposed for [firstItem, ...value] before the shrinks of value, as numbers of removed items */
type ParentLengthShrinks<T> = { firstItem: T; removedCounts: Set<number> };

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
    return this.wrapper(items, false, undefined, 0);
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
  ): IteratorObject<ShrinkCandidate<T>> {
    const shrinks: IteratorObject<ShrinkCandidate<T>>[] = [];
    for (let index = safeContext.startIndex; index < endIndex; ++index) {
      shrinks.push(
        makeLazy(() =>
          this.arb.shrink(value[index], safeContext.itemsContexts[index]).map((v): ShrinkCandidate<T> => {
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
              index, // shrunk item
            ];
          }),
        ),
      );
    }
    return joinAll(shrinks);
  }

  private shrinkImpl(
    value: T[],
    context: unknown,
    parentLengthShrinks: ParentLengthShrinks<T> | undefined,
  ): IteratorObject<ShrinkCandidate<T>> {
    if (value.length === 0) {
      return nil;
    }

    const safeContext: ArrayArbitraryContext =
      context !== undefined
        ? (context as ArrayArbitraryContext)
        : { shrunkOnce: false, lengthContext: undefined, itemsContexts: [], startIndex: 0 };

    // Numbers of items removed by our length shrinks, recorded while they get proposed: complete by the time the
    // shrinks of value.slice(1) start, so that these shrinks can skip the twins of ours
    const removedCounts = new Set<number>();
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
        // The parent removing the N first items of [first, ...value] gives [value[N - 1], ...value.slice(N)]:
        // the same array as removing the N first items of value whenever value[N - 1] is first, no need to try it twice
        .filter((lengthValue) => {
          const removedCount = value.length - lengthValue.value;
          removedCounts.add(removedCount);
          return (
            parentLengthShrinks === undefined ||
            !parentLengthShrinks.removedCounts.has(removedCount) ||
            !Object.is(parentLengthShrinks.firstItem, value[removedCount - 1])
          );
        })
        .map((lengthValue): ShrinkCandidate<T> => {
          const sliceStart = value.length - lengthValue.value;
          return [
            value
              .slice(sliceStart)
              .map((v, index) => new Value(cloneIfNeeded(v), safeContext.itemsContexts[index + sliceStart])), // array of length lengthValue.value
            lengthValue.context, // integer context for value lengthValue.value (the length)
            0,
            undefined, // no shrunk item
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
            };
            return this.shrinkImpl(value.slice(1), subContext, { firstItem: value[0], removedCounts })
              .filter((v) => this.minLength <= v[0].length + 1)
              .map((v): ShrinkCandidate<T> => {
                return [
                  [new Value(cloneIfNeeded(value[0]), safeContext.itemsContexts[0]), ...v[0]],
                  undefined,
                  0,
                  v[3] !== undefined ? v[3] + 1 : undefined,
                ];
              });
          })
        : nil,
    ]);
  }

  shrink(value: T[], context?: unknown): IteratorObject<Value<T[]>> {
    const shrinks = this.shrinkImpl(value, context, undefined);
    if (this.setBuilder === undefined) {
      // Without set constraints, preFilter never drops any item
      return shrinks.map((contextualValue) =>
        this.wrapper(contextualValue[0], true, contextualValue[1], contextualValue[2]),
      );
    }
    return this.shrinkWithSetBuilder(value, shrinks);
  }

  private *shrinkWithSetBuilder(value: T[], shrinks: IteratorObject<ShrinkCandidate<T>>): IteratorObject<Value<T[]>> {
    for (const [items, lengthContext, startIndex, shrunkItemIndex] of shrinks) {
      const shrunk = this.wrapper(items, true, lengthContext, startIndex);
      // When the shrunk item duplicates another item, preFilter drops one of them: if we get value without the shrunk
      // item, the length shrinks removing this item alone already proposed it (when it does not go below minLength)
      if (
        shrunkItemIndex !== undefined &&
        value.length - shrunkItemIndex > this.minLength &&
        isSameAsWithoutItem(shrunk.value_, value, shrunkItemIndex)
      ) {
        continue;
      }
      yield shrunk;
    }
    return undefined;
  }
}
