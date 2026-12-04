import type { GraphemeRange } from "../data/GraphemeRanges.js";

export type GraphemeRangeEntry = {
  num: number;
  build: (idInGroup: number) => string;
};

/**
 * Convert a range into an entry for mapToConstant
 *
 * Building entries has to be as cheap as possible: we build thousands of them the first time string units get requested
 * and most of them will never be asked for any value. As such strings are only computed on demand, no matter the
 * shape of the range.
 */
export function convertGraphemeRangeToMapToConstantEntry(
  range: GraphemeRange,
): GraphemeRangeEntry {
  const rangeStart = range[0];
  return {
    num: range.length === 1 ? 1 : range[1] - rangeStart + 1,
    build: (idInGroup) => String.fromCodePoint(rangeStart + idInGroup),
  };
}

/**
 * Convert a range into an entry for mapToConstant producing the NFD form of the code points of the range
 */
export function convertGraphemeRangeToNfdMapToConstantEntry(
  range: GraphemeRange,
): GraphemeRangeEntry {
  const rangeStart = range[0];
  return {
    num: range.length === 1 ? 1 : range[1] - rangeStart + 1,
    build: (idInGroup) =>
      String.fromCodePoint(rangeStart + idInGroup).normalize("NFD"),
  };
}

/**
 * Ranges have to be ordered and non-overlapping
 */
export function intersectGraphemeRanges(
  rangesA: GraphemeRange[],
  rangesB: GraphemeRange[],
): GraphemeRange[] {
  const mergedRanges: GraphemeRange[] = [];
  let cursorA = 0;
  let cursorB = 0;
  while (cursorA < rangesA.length && cursorB < rangesB.length) {
    const rangeA = rangesA[cursorA];
    const rangeAMin = rangeA[0];
    const rangeAMax = rangeA.length === 1 ? rangeA[0] : rangeA[1];
    const rangeB = rangesB[cursorB];
    const rangeBMin = rangeB[0];
    const rangeBMax = rangeB.length === 1 ? rangeB[0] : rangeB[1];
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
        const lastMergedRangeMax =
          lastMergedRange.length === 1
            ? lastMergedRange[0]
            : lastMergedRange[1];
        if (lastMergedRangeMax + 1 === min) {
          min = lastMergedRange[0];
          mergedRanges.pop();
        }
      }
      mergedRanges.push(min === max ? [min] : [min, max]);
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
