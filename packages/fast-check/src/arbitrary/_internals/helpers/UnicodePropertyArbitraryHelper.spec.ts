import { describe, expect, it } from 'vitest';
import { appendRangesForRegex, unicodeSetsClassSource } from './UnicodePropertyArbitraryHelper.js';
import type { GraphemeRange } from '../data/GraphemeRanges.js';
import type { RegexToken } from './TokenizeRegex.js';
import { tokenizeRegex } from './TokenizeRegex.js';

describe('appendRangesForRegex', () => {
  it.each([
    { regex: /^a$/u, expected: [[97, 97]] }, // singleton range
    { regex: /^[a-z]$/u, expected: [[97, 122]] }, // single range
    {
      regex: /^[A-CU-Z]$/u, // multiple ranges
      expected: [
        [65, 67],
        [85, 90],
      ],
    },
    { regex: /^[a-ÿ]$/u, expected: [[97, 255]] }, // range hitting upper bound
  ])('should collect ranges matching the $regex', ({ regex, expected }) => {
    // Arrange
    const ranges: GraphemeRange[] = [];

    // Act
    appendRangesForRegex(regex, 0, 255, ranges);

    // Assert
    expect(ranges).toEqual(expected);
  });
});

describe('unicodeSetsClassSource', () => {
  it.each(['&&', '--'])('should rebuild classes chaining thousands of %s operations in order', (operator) => {
    // Arrange
    type Pattern = Extract<RegexToken, { type: 'Pattern' }>;
    const operands = Array.from({ length: 20_000 }, (_, index) => `\\u{${(0x100 + index).toString(16)}}`);
    const source = `[${operands.join(operator)}]`;
    const ast = tokenizeRegex(new RegExp(source, 'v')) as Pattern;

    // Act
    const rebuilt = unicodeSetsClassSource(ast.alternatives[0].elements[0]);

    // Assert
    expect(rebuilt).toBe(source);
  });
});
