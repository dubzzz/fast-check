import { nat, oneof } from 'fast-check';
import type { Arbitrary } from 'fast-check';
import type { CodePointSet } from './CodePointSet.js';
import { codePointAt, countCodePointsUpTo, indexOfCodePoint } from './CodePointSet.js';
import { assertUnmappable } from './Unmappable.js';

const lastCodePoint = 0x10ffff;

/**
 * Last code points encoded with one, two and three bytes in UTF-8
 */
export const utf8Limits: number[] = [0x7f, 0x7ff, 0xffff];

/**
 * For strings made of one code point taken from a set
 *
 * It shrinks towards the smallest code point of the set.
 *
 * @param set - The code points that can be produced
 * @param limits - When specified, code points up to each of the limits are as likely to be produced as the set as a whole.
 * It prevents small sets of well-known code points from being hidden by huge ones.
 */
export function codePoint(set: CodePointSet, limits: number[] = []): Arbitrary<string> {
  const indexArbitraries: Arbitrary<number>[] = [];
  let previousSize = 0;
  for (const limit of [...limits, lastCodePoint]) {
    const size = countCodePointsUpTo(set, limit);
    if (size !== previousSize) {
      indexArbitraries.push(nat({ max: size - 1 }));
      previousSize = size;
    }
  }
  return oneof(...indexArbitraries).map(
    (index) => String.fromCodePoint(codePointAt(set, index)),
    (value) => {
      assertUnmappable(typeof value === 'string');
      const codePoint = value.codePointAt(0);
      assertUnmappable(codePoint !== undefined && String.fromCodePoint(codePoint) === value);
      const index = indexOfCodePoint(set, codePoint);
      assertUnmappable(index !== -1);
      return index;
    },
  );
}
