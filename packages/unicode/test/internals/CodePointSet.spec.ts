import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import type { CodePointSet } from '../../src/internals/CodePointSet.js';
import {
  codePointAt,
  codePointSetFromRanges,
  countCodePointsUpTo,
  decodeCodePointSet,
  indexOfCodePoint,
  mergeCodePointSets,
} from '../../src/internals/CodePointSet.js';

/** Sorted code points without any duplicate, kept close to each others to have some of them touching */
const codePointsArbitrary = fc
  .uniqueArray(fc.nat({ max: 200 }), { minLength: 1 })
  .map((codePoints) => codePoints.sort((a, b) => a - b));

function setOf(codePoints: number[]): CodePointSet {
  return codePointSetFromRanges(codePoints.map((codePoint) => [codePoint, codePoint]));
}

describe('codePointSetFromRanges', () => {
  it('should keep track of the offset of each range', () => {
    const set = codePointSetFromRanges([
      [0x20, 0x7e],
      [0xa0, 0xa8],
      [0x1f600, 0x1f600],
    ]);
    expect(set).toEqual({
      firsts: [0x20, 0xa0, 0x1f600],
      lasts: [0x7e, 0xa8, 0x1f600],
      offsets: [0, 95, 104],
      size: 105,
    });
  });

  it('should merge ranges touching each others', () => {
    const set = codePointSetFromRanges([
      [1, 2],
      [3, 3],
      [4, 9],
      [11, 12],
    ]);
    expect(set).toEqual({ firsts: [1, 11], lasts: [9, 12], offsets: [0, 9], size: 11 });
  });
});

describe('decodeCodePointSet', () => {
  it('should decode gaps and lengths expressed in base 36', () => {
    // 'w' is 32 and '2m' is 94: range starting at 32 with 94 code points after its first one
    // 'x' is 33 and '8' is 8: 33 code points skipped after 126, range starting at 160 with 8 code points after its first one
    expect(decodeCodePointSet('w.2m.x.8')).toEqual(
      codePointSetFromRanges([
        [0x20, 0x7e],
        [0xa0, 0xa8],
      ]),
    );
  });

  it('should decode a set starting at zero', () => {
    expect(decodeCodePointSet('0.9.1.1')).toEqual(
      codePointSetFromRanges([
        [0x00, 0x09],
        [0x0b, 0x0c],
      ]),
    );
  });
});

describe('mergeCodePointSets', () => {
  it('should build the set made of the code points of all the sets', async () => {
    await fc.assert(
      fc.property(
        fc.uniqueArray(fc.tuple(fc.nat({ max: 200 }), fc.nat({ max: 2 })), {
          selector: ([codePoint]) => codePoint,
          minLength: 1,
        }),
        (codePointsAndTargets) => {
          // Arrange
          const sorted = codePointsAndTargets.sort(([codePointA], [codePointB]) => codePointA - codePointB);
          const sets = [0, 1, 2].map((target) =>
            setOf(sorted.filter(([, selected]) => selected === target).map(([codePoint]) => codePoint)),
          );

          // Act
          const merged = mergeCodePointSets(sets);

          // Assert
          expect(merged).toEqual(setOf(sorted.map(([codePoint]) => codePoint)));
        },
      ),
    );
  });
});

describe('codePointAt', () => {
  it('should find the code points in ascending order', async () => {
    await fc.assert(
      fc.property(codePointsArbitrary, (codePoints) => {
        const set = setOf(codePoints);
        expect(set.size).toBe(codePoints.length);
        expect(codePoints.map((_, index) => codePointAt(set, index))).toEqual(codePoints);
      }),
    );
  });
});

describe('indexOfCodePoint', () => {
  it('should find the index of any code point of the set', async () => {
    await fc.assert(
      fc.property(codePointsArbitrary, (codePoints) => {
        const set = setOf(codePoints);
        expect(codePoints.map((codePoint) => indexOfCodePoint(set, codePoint))).toEqual(
          codePoints.map((_, index) => index),
        );
      }),
    );
  });

  it('should not find code points not being part of the set', async () => {
    await fc.assert(
      fc.property(codePointsArbitrary, fc.nat({ max: 250 }), (codePoints, codePoint) => {
        fc.pre(!codePoints.includes(codePoint));
        expect(indexOfCodePoint(setOf(codePoints), codePoint)).toBe(-1);
      }),
    );
  });
});

describe('countCodePointsUpTo', () => {
  it('should count the code points being less or equal to the limit', async () => {
    await fc.assert(
      fc.property(codePointsArbitrary, fc.nat({ max: 250 }), (codePoints, limit) => {
        const expectedCount = codePoints.filter((codePoint) => codePoint <= limit).length;
        expect(countCodePointsUpTo(setOf(codePoints), limit)).toBe(expectedCount);
      }),
    );
  });
});
