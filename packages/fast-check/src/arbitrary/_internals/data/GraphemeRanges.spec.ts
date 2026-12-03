import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import * as fc from 'fast-check';
import type { GraphemeRange } from './GraphemeRanges.js';
import {
  autonomousDecomposableGraphemeRanges,
  autonomousGraphemeRanges,
  decodeGraphemeRanges,
} from './GraphemeRanges.js';

/**
 * Encoder producing the compact form read by decodeGraphemeRanges.
 * It can be used to regenerate the compact data whenever ranges have to be updated.
 */
function encodeGraphemeRanges(ranges: GraphemeRange[]): string {
  // From ranges to trits: each number is written as its bijective base-2 digits (1 and 2) followed by a 0
  const trits: number[] = [];
  const pushNumber = (value: number) => {
    if (!Number.isInteger(value) || value < 0) {
      throw new Error(`Unable to encode ${value}, ranges must be sorted, disjoint and non-adjacent`);
    }
    const digits: number[] = [];
    for (let remaining = value; remaining !== 0; remaining = (remaining - digits[0]) / 2) {
      digits.unshift(2 - (remaining % 2));
    }
    trits.push(...digits, 0);
  };
  let previousEnd = 0;
  for (const range of ranges) {
    pushNumber(range[0] - previousEnd - 2);
    pushNumber(rangeEnd(range) - range[0]);
    previousEnd = rangeEnd(range);
  }
  // From trits to characters: 4 trits per character, or 5 whenever the fifth one is a 2 and the four first ones are
  // small enough (the decoder reads the trits of charCode % 92 + 80, ie. a value in [81, 171])
  let encoded = '';
  for (let index = 0; index < trits.length;) {
    // Missing trits are filled with 1s: they never close any number, so they are ignored by the decoder
    const [t0 = 1, t1 = 1, t2 = 1, t3 = 1, t4] = trits.slice(index, index + 5);
    const lowTrits = t0 + 3 * t1 + 9 * t2 + 27 * t3;
    const hasFifthTrit = lowTrits <= 9 && t4 === 2;
    index += hasFifthTrit ? 5 : 4;
    const charCode = (hasFifthTrit ? 162 : 81) + lowTrits - 80; // in [1, 91]
    encoded += String.fromCharCode(charCode < 35 ? charCode + 92 : charCode); // skipping space, !, " and \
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

  it('should be fed with printable characters requiring no escaping', async () => {
    await fc.assert(
      fc.property(encodableRangesArbitrary(), (ranges) => {
        // Arrange / Act
        const encoded = encodeGraphemeRanges(ranges);

        // Assert
        expect(encoded).toMatch(/^[#-[\]-~]*$/); // all printable characters except space, !, " and \
      }),
    );
  });
});

describe('autonomousGraphemeRanges', () => {
  it('should be made of 779 ranges gathering 31828 code points', () => {
    expect(autonomousGraphemeRanges).toHaveLength(779);
    expect(countCodePoints(autonomousGraphemeRanges)).toBe(31828);
  });

  it('should be made of sorted, disjoint and merged ranges', () => {
    assertSortedDisjointAndMerged(autonomousGraphemeRanges);
  });

  it('should not contain any half surrogate pair', () => {
    for (const codePoint of codePointsOf(autonomousGraphemeRanges)) {
      expect(codePoint < 0xd800 || codePoint > 0xdfff).toBe(true);
    }
  });

  it('should not have been altered', () => {
    // Digest computed on the uncompressed version of the ranges
    expect(digestOf(autonomousGraphemeRanges)).toBe('6be4da76786d56161ba4d0b4fccde1f7cd0fc116425fd090b658fa5a04ccbdc1');
  });
});

describe('autonomousDecomposableGraphemeRanges', () => {
  it('should be made of 197 ranges gathering 980 code points', () => {
    expect(autonomousDecomposableGraphemeRanges).toHaveLength(197);
    expect(countCodePoints(autonomousDecomposableGraphemeRanges)).toBe(980);
  });

  it('should be made of sorted, disjoint and merged ranges', () => {
    assertSortedDisjointAndMerged(autonomousDecomposableGraphemeRanges);
  });

  it('should only contain code points being autonomous graphemes', () => {
    const autonomous = new Set(codePointsOf(autonomousGraphemeRanges));
    for (const codePoint of codePointsOf(autonomousDecomposableGraphemeRanges)) {
      expect(autonomous.has(codePoint)).toBe(true);
    }
  });

  it('should only contain NFD decomposable code points with distinct decompositions', () => {
    const decompositions = new Set<string>();
    for (const codePoint of codePointsOf(autonomousDecomposableGraphemeRanges)) {
      const grapheme = String.fromCodePoint(codePoint);
      const decomposed = grapheme.normalize('NFD');
      expect(decomposed).not.toBe(grapheme);
      expect(decompositions.has(decomposed)).toBe(false);
      decompositions.add(decomposed);
    }
  });

  it('should not have been altered', () => {
    // Digest computed on the uncompressed version of the ranges
    expect(digestOf(autonomousDecomposableGraphemeRanges)).toBe(
      'c45a321d1362767787ea56a3c2e6d4d14249f7d58f38c3561ffe893962669f31',
    );
  });
});
