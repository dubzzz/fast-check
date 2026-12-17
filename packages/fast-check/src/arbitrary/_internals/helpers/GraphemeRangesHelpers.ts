import type { GraphemeRange } from '../data/GraphemeRanges.js';

export type GraphemeRangeEntry = { num: number; build: (idInGroup: number) => string };

/**
 * Convert a range into an entry for mapToConstant
 */
export function convertGraphemeRangeToMapToConstantEntry(range: GraphemeRange): GraphemeRangeEntry {
  const start = range[0];
  if (start === range[1]) {
    const codePointString = String.fromCodePoint(start);
    return { num: 1, build: () => codePointString };
  }
  return { num: range[1] - start + 1, build: (idInGroup) => String.fromCodePoint(start + idInGroup) };
}

/**
 * Ranges have to be ordered and non-overlapping
 */
export function intersectGraphemeRanges(rangesA: GraphemeRange[], rangesB: GraphemeRange[]): GraphemeRange[] {
  const mergedRanges: GraphemeRange[] = [];
  let cursorA = 0;
  let cursorB = 0;
  while (cursorA < rangesA.length && cursorB < rangesB.length) {
    const rangeA = rangesA[cursorA];
    const rangeAMin = rangeA[0];
    const rangeAMax = rangeA[1];
    const rangeB = rangesB[cursorB];
    const rangeBMin = rangeB[0];
    const rangeBMax = rangeB[1];
    if (rangeAMax < rangeBMin) {
      cursorA += 1;
    } else if (rangeBMax < rangeAMin) {
      cursorB += 1;
    } else {
      // rangeAMax >= rangeBMin and rangeBMax >= rangeAMin
      // so the range intersect
      // With rangeAMin <= rangeBMin:
      // A:   |          |
      // B:        |        |
      // A:   |          |
      // B:        |   |
      // Otherwise:
      // A:            | |
      // B:        |        |
      // A:            |         |
      // B:        |        |
      let min = Math.max(rangeAMin, rangeBMin);
      const max = Math.min(rangeAMax, rangeBMax);
      if (mergedRanges.length >= 1) {
        const lastMergedRange = mergedRanges[mergedRanges.length - 1];
        if (lastMergedRange[1] + 1 === min) {
          min = lastMergedRange[0];
          mergedRanges.pop();
        }
      }
      mergedRanges.push([min, max]);
      if (rangeAMax <= max) {
        cursorA += 1;
      }
      if (rangeBMax <= max) {
        cursorB += 1;
      }
    }
  }
  return mergedRanges;
}
