import { Arbitrary } from '../../check/arbitrary/definition/Arbitrary.js';
import { Value } from '../../check/arbitrary/definition/Value.js';
import type { Random } from '../../random/generator/Random.js';
import { nil } from '../../utils/iterator.js';
import { isSubarrayOf } from './helpers/IsSubarrayOf.js';
import { IntegerArbitrary } from './IntegerArbitrary.js';

type SubarrayArbitraryContext = {
  /** Position of the last accepted removal, the next scan starts from it */
  cursor: number;
  /** Removing that many items at cursor gives back an array that already passed (0: none known) */
  passingSize: number;
};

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
      undefined,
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
    if (value.length <= this.minLength) {
      return nil;
    }
    return this.shrinkFromCursor(value, context as SubarrayArbitraryContext | undefined);
  }

  /**
   * Remove chunks of consecutive items: at each position, from the largest chunk (all the removable items from there)
   * down to a single item, halving the size of the chunk each time.
   *
   * The scan starts at the position of the last accepted removal and wraps around to the positions before it,
   * so that a success does not restart the scan from the first position.
   * Every stream proposes the same removals as a stream without any context, the context only changes their order.
   */
  private *shrinkFromCursor(value: T[], context: SubarrayArbitraryContext | undefined): IteratorObject<Value<T[]>> {
    // Removals stop before the last minLength items, so that shrunk values keep at least minLength items
    const numPositions = value.length - this.minLength;
    // The cursor gets out of range when the last accepted removal took all the removable items after it
    const resume = context !== undefined && context.cursor < numPositions;
    const cursor = resume ? context.cursor : 0;
    const cursorPassingSize = resume ? context.passingSize : 0;
    // passingSize: number of items whose removal at pos already passed (0: none)
    const removeChunk = (pos: number, size: number, passingSize: number): Value<T[]> => {
      const nextContext: SubarrayArbitraryContext = {
        cursor: pos,
        // After this removal, removing passingSize - size more items at pos gives back the array that passed
        passingSize: passingSize !== 0 ? passingSize - size : 0,
      };
      return new Value(value.slice(0, pos).concat(value.slice(pos + size)), nextContext);
    };

    for (let step = 0; step !== numPositions; ++step) {
      const pos = cursor + step < numPositions ? cursor + step : cursor + step - numPositions;
      let size = numPositions - pos;
      let passingSize = 0;
      if (step === 0 && cursorPassingSize !== 0) {
        // Removing cursorPassingSize items at cursor already passed and larger removals are likely to pass too,
        // so we postpone them to the end of the stream
        while (size >= cursorPassingSize) {
          size = Math.floor(size / 2);
        }
        passingSize = cursorPassingSize;
      }
      for (; size > 0; size = Math.floor(size / 2)) {
        yield removeChunk(pos, size, passingSize);
        passingSize = size;
      }
    }

    if (cursorPassingSize !== 0) {
      // Postponed removals are not dropped, not even the one that already passed: values shrunk alongside this one
      // (in a tuple, a record...) may have changed since then and made it fail
      let passingSize = 0;
      for (let size = numPositions - cursor; size >= cursorPassingSize; size = Math.floor(size / 2)) {
        yield removeChunk(cursor, size, passingSize);
        passingSize = size;
      }
    }
    return undefined;
  }
}
