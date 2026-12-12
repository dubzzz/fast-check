/**
 * Set of code points stored as ranges, ranges are sorted and never touch each others
 */
export type CodePointSet = {
  /** First code point of each range */
  firsts: number[];
  /** Last code point of each range */
  lasts: number[];
  /** Number of code points held by the ranges coming before each range */
  offsets: number[];
  /** Number of code points in the set */
  size: number;
};

/**
 * Build a set out of ranges, ranges have to be sorted and not to overlap
 */
export function codePointSetFromRanges(ranges: [first: number, last: number][]): CodePointSet {
  const set: CodePointSet = { firsts: [], lasts: [], offsets: [], size: 0 };
  for (const [first, last] of ranges) {
    const numRanges = set.firsts.length;
    if (numRanges !== 0 && set.lasts[numRanges - 1] + 1 === first) {
      set.lasts[numRanges - 1] = last; // touching the previous range, we merge them
    } else {
      set.firsts.push(first);
      set.lasts.push(last);
      set.offsets.push(set.size);
    }
    set.size += last - first + 1;
  }
  return set;
}

/**
 * Decode a set from its encoded form
 *
 * The encoded form is a list of numbers in base 36 separated by dots. Each range comes with two numbers:
 * the number of code points between the previous range and this one, and the length of the range minus one.
 */
export function decodeCodePointSet(encoded: string): CodePointSet {
  const numbers = encoded.split('.');
  const ranges: [number, number][] = [];
  let next = 0; // first code point coming after the previous range
  for (let index = 0; index !== numbers.length; index += 2) {
    const first = next + parseInt(numbers[index], 36);
    const last = first + parseInt(numbers[index + 1], 36);
    ranges.push([first, last]);
    next = last + 1;
  }
  return codePointSetFromRanges(ranges);
}

/**
 * Merge sets not sharing any code point into one
 */
export function mergeCodePointSets(sets: CodePointSet[]): CodePointSet {
  const ranges: [number, number][] = [];
  for (const set of sets) {
    for (let index = 0; index !== set.firsts.length; ++index) {
      ranges.push([set.firsts[index], set.lasts[index]]);
    }
  }
  return codePointSetFromRanges(ranges.sort((rangeA, rangeB) => rangeA[0] - rangeB[0]));
}

/**
 * Find the index of the last entry being less or equal to value, -1 if none
 */
export function lastIndexNotAbove(sortedValues: number[], value: number): number {
  let min = 0;
  let max = sortedValues.length;
  while (min !== max) {
    const mid = (min + max) >>> 1;
    if (sortedValues[mid] <= value) {
      min = mid + 1;
    } else {
      max = mid;
    }
  }
  return min - 1;
}

/**
 * Extract the code point at a given index, with 0 being the smallest code point of the set
 */
export function codePointAt(set: CodePointSet, index: number): number {
  const rangeIndex = lastIndexNotAbove(set.offsets, index);
  return set.firsts[rangeIndex] + index - set.offsets[rangeIndex];
}

/**
 * Find the index of a code point, -1 if the code point is not part of the set
 */
export function indexOfCodePoint(set: CodePointSet, codePoint: number): number {
  const rangeIndex = lastIndexNotAbove(set.firsts, codePoint);
  if (rangeIndex === -1 || codePoint > set.lasts[rangeIndex]) {
    return -1;
  }
  return set.offsets[rangeIndex] + codePoint - set.firsts[rangeIndex];
}

/**
 * Count the code points of the set being less or equal to a limit
 */
export function countCodePointsUpTo(set: CodePointSet, limit: number): number {
  const rangeIndex = lastIndexNotAbove(set.firsts, limit);
  if (rangeIndex === -1) {
    return 0;
  }
  return set.offsets[rangeIndex] + Math.min(limit, set.lasts[rangeIndex]) - set.firsts[rangeIndex] + 1;
}
