import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import * as fc from 'fast-check';
import type { GraphemeRange } from './GraphemeRanges.js';
import {
  decodeGraphemeRanges,
  getAutonomousDecomposableGraphemeRanges,
  getAutonomousGraphemeRanges,
} from './GraphemeRanges.js';

/**
 * Digits of a value written in bijective base: digits go from 1 to base, most significant first, no digit for 0
 */
function bijectiveDigits(value: number, base: number): number[] {
  const digits: number[] = [];
  for (let remaining = value; remaining !== 0; remaining = Math.floor((remaining - 1) / base)) {
    digits.unshift(((remaining - 1) % base) + 1);
  }
  return digits;
}

/**
 * Encoder producing the compact form read by decodeGraphemeRanges.
 * It can be used to regenerate the compact data whenever ranges have to be updated.
 */
function encodeGraphemeRanges(ranges: GraphemeRange[]): string {
  let encoded = '';
  let previousEnd = 0;
  for (const range of ranges) {
    const gap = range[0] - previousEnd - 2;
    const length = rangeEnd(range) - range[0];
    if (!Number.isInteger(gap) || gap < 0 || !Number.isInteger(length) || length < 0) {
      throw new Error(`Unable to encode [${range.join(', ')}], ranges must be sorted, disjoint and non-adjacent`);
    }
    // Digits of floor(gap / 4) in bijective base 21: characters of code 96 to 116
    for (const digit of bijectiveDigits(Math.floor(gap / 4), 21)) {
      encoded += String.fromCharCode(95 + digit);
    }
    // Digits of floor(length / 16) in bijective base 10: characters of code 117 to 126
    for (const digit of bijectiveDigits(Math.floor(length / 16), 10)) {
      encoded += String.fromCharCode(116 + digit);
    }
    // Last character of the range, code in 32 to 95: length % 16 on its four lowest bits, gap % 4 above
    encoded += String.fromCharCode(32 + 16 * (gap % 4) + (length % 16));
    previousEnd = rangeEnd(range);
  }
  return encoded;
}

/**
 * Arbitrary producing sorted, disjoint and non-adjacent ranges, the first one starting at 2 or above
 */
function encodableRangesArbitrary(): fc.Arbitrary<GraphemeRange[]> {
  return fc.array(fc.tuple(fc.nat({ max: 0x10ffff }), fc.nat({ max: 0x10ffff }))).map((rawRanges) => {
    const ranges: GraphemeRange[] = [];
    let previousEnd = 0;
    for (const [gap, length] of rawRanges) {
      const start = previousEnd + 2 + gap;
      ranges.push(length === 0 ? [start] : [start, start + length]);
      previousEnd = start + length;
    }
    return ranges;
  });
}

function rangeEnd(range: GraphemeRange): number {
  return range.length === 1 ? range[0] : range[1];
}

function countCodePoints(ranges: GraphemeRange[]): number {
  return ranges.reduce((acc, range) => acc + rangeEnd(range) - range[0] + 1, 0);
}

function digestOf(ranges: GraphemeRange[]): string {
  return createHash('sha256').update(JSON.stringify(ranges)).digest('hex');
}

function assertSortedDisjointAndMerged(ranges: GraphemeRange[]): void {
  let previousEnd = -2;
  for (const range of ranges) {
    if (range.length === 2) {
      expect(range[1]).toBeGreaterThan(range[0]);
    }
    expect(range[0]).toBeGreaterThan(previousEnd + 1); // ie. not overlapping and not adjacent
    previousEnd = rangeEnd(range);
  }
  expect(previousEnd).toBeLessThanOrEqual(0x10ffff);
}

function* codePointsOf(ranges: GraphemeRange[]): Generator<number> {
  for (const range of ranges) {
    for (let codePoint = range[0]; codePoint <= rangeEnd(range); ++codePoint) {
      yield codePoint;
    }
  }
}

describe('decodeGraphemeRanges', () => {
  it('should decode back any encoded sorted, disjoint and non-adjacent ranges', async () => {
    await fc.assert(
      fc.property(encodableRangesArbitrary(), (ranges) => {
        // Arrange
        const encoded = encodeGraphemeRanges(ranges);

        // Act
        const decoded = decodeGraphemeRanges(encoded);

        // Assert
        expect(decoded).toEqual(ranges);
      }),
    );
  });

  it('should be fed with printable ASCII characters only', async () => {
    await fc.assert(
      fc.property(encodableRangesArbitrary(), (ranges) => {
        // Arrange / Act
        const encoded = encodeGraphemeRanges(ranges);

        // Assert
        expect(encoded).toMatch(/^[ -~]*$/);
      }),
    );
  });
});

describe('getAutonomousGraphemeRanges', () => {
  it('should always return the same instance', () => {
    expect(getAutonomousGraphemeRanges()).toBe(getAutonomousGraphemeRanges());
  });

  it('should be left unchanged by an encoding followed by a decoding', () => {
    // Arrange / Act
    const encoded = encodeGraphemeRanges(getAutonomousGraphemeRanges());

    // Assert
    expect(encoded).toHaveLength(1523);
    expect(decodeGraphemeRanges(encoded)).toEqual(getAutonomousGraphemeRanges());
  });

  it('should be made of 779 ranges gathering 31828 code points', () => {
    expect(getAutonomousGraphemeRanges()).toHaveLength(779);
    expect(countCodePoints(getAutonomousGraphemeRanges())).toBe(31828);
  });

  it('should be made of sorted, disjoint and merged ranges', () => {
    assertSortedDisjointAndMerged(getAutonomousGraphemeRanges());
  });

  it('should not contain any half surrogate pair', () => {
    for (const codePoint of codePointsOf(getAutonomousGraphemeRanges())) {
      expect(codePoint < 0xd800 || codePoint > 0xdfff).toBe(true);
    }
  });

  it('should not have been altered', () => {
    // Digest computed on the uncompressed version of the ranges
    expect(digestOf(getAutonomousGraphemeRanges())).toBe(
      '6be4da76786d56161ba4d0b4fccde1f7cd0fc116425fd090b658fa5a04ccbdc1',
    );
  });
});

describe('getAutonomousDecomposableGraphemeRanges', () => {
  it('should always return the same instance', () => {
    expect(getAutonomousDecomposableGraphemeRanges()).toBe(getAutonomousDecomposableGraphemeRanges());
  });

  it('should be left unchanged by an encoding followed by a decoding', () => {
    // Arrange / Act
    const encoded = encodeGraphemeRanges(getAutonomousDecomposableGraphemeRanges());

    // Assert
    expect(encoded).toHaveLength(296);
    expect(decodeGraphemeRanges(encoded)).toEqual(getAutonomousDecomposableGraphemeRanges());
  });

  it('should be made of 197 ranges gathering 980 code points', () => {
    expect(getAutonomousDecomposableGraphemeRanges()).toHaveLength(197);
    expect(countCodePoints(getAutonomousDecomposableGraphemeRanges())).toBe(980);
  });

  it('should be made of sorted, disjoint and merged ranges', () => {
    assertSortedDisjointAndMerged(getAutonomousDecomposableGraphemeRanges());
  });

  it('should only contain code points being autonomous graphemes', () => {
    const autonomous = new Set(codePointsOf(getAutonomousGraphemeRanges()));
    for (const codePoint of codePointsOf(getAutonomousDecomposableGraphemeRanges())) {
      expect(autonomous.has(codePoint)).toBe(true);
    }
  });

  it('should only contain NFD decomposable code points with distinct decompositions', () => {
    const decompositions = new Set<string>();
    for (const codePoint of codePointsOf(getAutonomousDecomposableGraphemeRanges())) {
      const grapheme = String.fromCodePoint(codePoint);
      const decomposed = grapheme.normalize('NFD');
      expect(decomposed).not.toBe(grapheme);
      expect(decompositions.has(decomposed)).toBe(false);
      decompositions.add(decomposed);
    }
  });

  it('should not have been altered', () => {
    // Digest computed on the uncompressed version of the ranges
    expect(digestOf(getAutonomousDecomposableGraphemeRanges())).toBe(
      'c45a321d1362767787ea56a3c2e6d4d14249f7d58f38c3561ffe893962669f31',
    );
  });
});
