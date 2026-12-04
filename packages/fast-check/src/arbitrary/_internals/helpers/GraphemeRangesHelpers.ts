import type { GraphemeRange } from "../data/GraphemeRanges.js";

export type GraphemeRangeEntry = {
  num: number;
  build: (idInGroup: number) => string;
};

/**
 * Convert a range into an entry for mapToConstant
 */
export function convertGraphemeRangeToMapToConstantEntry(
  range: GraphemeRange,
): GraphemeRangeEntry {
  if (range.length === 1) {
    const codePointString = String.fromCodePoint(range[0]);
    return { num: 1, build: () => codePointString };
  }
  const rangeStart = range[0];
  return {
    num: range[1] - range[0] + 1,
    build: (idInGroup) => String.fromCodePoint(rangeStart + idInGroup),
  };
}

/**
 * Ranges have to be ordered and non-overlapping
 *
 * The ranges being returned may be the exact same instances as the ones received as inputs: none of them should be
 * altered by the callers.
 */
export function intersectGraphemeRanges(
  rangesA: GraphemeRange[],
  rangesB: GraphemeRange[],
): GraphemeRange[] {
  const mergedRanges: GraphemeRange[] = [];
  const lengthA = rangesA.length;
  const lengthB = rangesB.length;
  if (lengthA === 0 || lengthB === 0) {
    return mergedRanges;
  }
  let cursorA = 0;
  let cursorB = 0;
  // Bounds of the ranges under the cursors, only refreshed when the related cursor moves
  let rangeA = rangesA[0];
  let rangeAMin = rangeA[0];
  let rangeAMax = rangeA.length === 1 ? rangeAMin : rangeA[1];
  let rangeB = rangesB[0];
  let rangeBMin = rangeB[0];
  let rangeBMax = rangeB.length === 1 ? rangeBMin : rangeB[1];
  // Bounds of the last range pushed into mergedRanges, only meaningful when numMerged !== 0
  let numMerged = 0;
  let lastMergedMin = 0;
  let lastMergedMax = 0;
  while (true) {
    if (rangeAMax < rangeBMin) {
      if (++cursorA === lengthA) {
        break;
      }
      rangeA = rangesA[cursorA];
      rangeAMin = rangeA[0];
      rangeAMax = rangeA.length === 1 ? rangeAMin : rangeA[1];
    } else if (rangeBMax < rangeAMin) {
      if (++cursorB === lengthB) {
        break;
      }
      rangeB = rangesB[cursorB];
      rangeBMin = rangeB[0];
      rangeBMax = rangeB.length === 1 ? rangeBMin : rangeB[1];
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
      const min = rangeAMin < rangeBMin ? rangeBMin : rangeAMin;
      const max = rangeAMax < rangeBMax ? rangeAMax : rangeBMax;
      if (numMerged !== 0 && lastMergedMax + 1 === min) {
        // Contiguous with the last range: we extend it (in a new instance, the previous one may be one of the inputs)
        mergedRanges[numMerged - 1] = [lastMergedMin, max];
      } else {
        // Whenever one of the two ranges is fully included into the other one, we reuse its instance
        // except if it is a range of one code point declared as [number, number] instead of [number]
        mergedRanges[numMerged++] =
          min !== max
            ? min === rangeBMin && max === rangeBMax
              ? rangeB
              : min === rangeAMin && max === rangeAMax
                ? rangeA
                : [min, max]
            : rangeB.length === 1
              ? rangeB
              : rangeA.length === 1
                ? rangeA
                : [min];
        lastMergedMin = min;
      }
      lastMergedMax = max;
      // At least one of the two cursors moves as max is either rangeAMax or rangeBMax
      const moveA = rangeAMax === max;
      if (rangeBMax === max) {
        if (++cursorB === lengthB) {
          break;
        }
        rangeB = rangesB[cursorB];
        rangeBMin = rangeB[0];
        rangeBMax = rangeB.length === 1 ? rangeBMin : rangeB[1];
      }
      if (moveA) {
        if (++cursorA === lengthA) {
          break;
        }
        rangeA = rangesA[cursorA];
        rangeAMin = rangeA[0];
        rangeAMax = rangeA.length === 1 ? rangeAMin : rangeA[1];
      }
    }
  }
  return mergedRanges;
}
