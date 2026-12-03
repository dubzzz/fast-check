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
  const chunks: string[] = [];
  let previousEnd = -1;
  for (const range of ranges) {
    const start = range[0];
    const startChunk = (start - previousEnd - 1).toString(36);
    if (range.length === 1) {
      chunks.push(startChunk);
      previousEnd = start;
    } else {
      chunks.push(`${startChunk}.${(range[1] - start).toString(36)}`);
      previousEnd = range[1];
    }
  }
  return chunks.join(',');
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
  it('should decode back any encoded sorted and disjoint ranges', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.tuple(fc.nat({ max: 0x1000 }), fc.option(fc.integer({ min: 1, max: 0x1000 }), { nil: undefined })),
          {
            minLength: 1,
          },
        ),
        (rawRanges) => {
          // Arrange
          const ranges: GraphemeRange[] = [];
          let previousEnd = -1;
          for (const [gap, length] of rawRanges) {
            const start = previousEnd + 1 + gap;
            const range: GraphemeRange = length === undefined ? [start] : [start, start + length];
            ranges.push(range);
            previousEnd = rangeEnd(range);
          }
          const encoded = encodeGraphemeRanges(ranges);

          // Act
          const decoded = decodeGraphemeRanges(encoded);

          // Assert
          expect(decoded).toEqual(ranges);
        },
      ),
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
