import { Arbitrary } from '../../check/arbitrary/definition/Arbitrary.js';
import { Value } from '../../check/arbitrary/definition/Value.js';
import type { Random } from '../../random/generator/Random.js';
import { nil } from '../../utils/iterator.js';
import { isSubarrayOf } from './helpers/IsSubarrayOf.js';
import { IntegerArbitrary } from './IntegerArbitrary.js';

export class SubarrayArbitrary<T> extends Arbitrary<T[]> {
  readonly lengthArb: Arbitrary<number>;
  readonly biasedLengthArb: Arbitrary<number>;
  constructor(
    readonly originalArray: readonly T[],
    readonly isOrdered: boolean,
    readonly minLength: number,
    readonly maxLength: number,
  ) {
    super();
    if (minLength < 0 || minLength > originalArray.length)
      throw new Error(
        'fc.*{s|S}ubarrayOf expects the minimal length to be between 0 and the size of the original array',
      );
    if (maxLength < 0 || maxLength > originalArray.length)
      throw new Error(
        'fc.*{s|S}ubarrayOf expects the maximal length to be between 0 and the size of the original array',
      );
    if (minLength > maxLength)
      throw new Error('fc.*{s|S}ubarrayOf expects the minimal length to be inferior or equal to the maximal length');

    this.lengthArb = new IntegerArbitrary(minLength, maxLength);
    this.biasedLengthArb =
      minLength !== maxLength
        ? new IntegerArbitrary(minLength, minLength + Math.floor(Math.log(maxLength - minLength) / Math.log(2)))
        : this.lengthArb;
  }

  generate(mrng: Random, biasFactor: number | undefined): Value<T[]> {
    const lengthArb =
      biasFactor !== undefined && mrng.nextInt(1, biasFactor) === 1 ? this.biasedLengthArb : this.lengthArb;
    const size = lengthArb.generate(mrng, undefined);
    const sizeValue = size.value;

    const remainingElements = this.originalArray.map((_v, idx) => idx);
    const ids: number[] = [];
    for (let index = 0; index !== sizeValue; ++index) {
      const selectedIdIndex = mrng.nextInt(0, remainingElements.length - 1);
      ids.push(remainingElements[selectedIdIndex]);
      remainingElements.splice(selectedIdIndex, 1);
    }
    if (this.isOrdered) {
      ids.sort((a, b) => a - b);
    }

    return new Value(
      ids.map((i) => this.originalArray[i]),
      size.context,
    );
  }

  canShrinkWithoutContext(value: unknown): value is T[] {
    if (!Array.isArray(value)) {
      return false;
    }
    if (!this.lengthArb.canShrinkWithoutContext(value.length)) {
      return false;
    }
    return isSubarrayOf(this.originalArray, value);
  }

  shrink(value: T[], context: unknown): IteratorObject<Value<T[]>> {
    // shrinking one by one is not the most comprehensive
    // but allows a reasonable number of entries in the shrink
    if (value.length === 0) {
      return nil;
    }
    return this.shrinkImpl(value, this.lengthArb.shrink(value.length, context));
  }

  /**
   * Shrunk values of value, depth by depth.
   *
   * The values produced at a given depth start with the depth first items of value, untouched, and end with its k last
   * items, for each shrunk value k of the number of items following these depth first ones.
   *
   * Looping over the depths, rather than recursing on value.slice(1), keeps the cost of a produced value linear in the
   * length of value and the depth of the call stack constant.
   */
  private *shrinkImpl(value: T[], lengthShrinks: IteratorObject<Value<number>>): IteratorObject<Value<T[]>> {
    for (const newSize of lengthShrinks) {
      yield new Value(
        value.slice(value.length - newSize.value), // array of length newSize.value
        newSize.context, // integer context for value newSize.value (the length)
      );
    }
    const keptItems: T[] = [];
    for (let depth = 1; value.length - depth > this.minLength; ++depth) {
      keptItems.push(value[depth - 1]);
      for (const newSize of this.lengthArb.shrink(value.length - depth, undefined)) {
        yield new Value(
          keptItems.concat(value.slice(value.length - newSize.value)), // array of length depth + newSize.value
          undefined, // newSize.context refers to the number of items following the kept ones, not to the length
        );
      }
    }
    return undefined;
  }
}
