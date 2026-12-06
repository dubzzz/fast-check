import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { appendRangesForRegex, unicodePropertyArbitrary } from './UnicodePropertyArbitraryHelper.js';
import type { GraphemeRange } from '../data/GraphemeRanges.js';
import type { ResolvedUnicodeProperty } from './UnicodePropertyData.js';
import {
  assertProduceCorrectValues,
  assertProduceSameValueGivenSameSeed,
  assertProduceValuesShrinkableWithoutContext,
  assertShrinkProducesSameValueWithoutInitialContext,
} from '../../__test-helpers__/ArbitraryAssertions.js';

describe('appendRangesForRegex', () => {
  it.each([
    { regex: /^a$/u, expected: [[97]] }, // singleton range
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

describe('unicodePropertyArbitrary', () => {
  const property = (overrides: Partial<ResolvedUnicodeProperty>): ResolvedUnicodeProperty => ({
    type: 'UnicodeProperty',
    name: 'General_Category',
    value: 'Lu',
    negative: false,
    shorthand: true,
    binary: false,
    ...overrides,
  });
  const properties = [
    { label: '\\p{Lu}', node: property({}), regex: /^\p{Lu}$/u }, // shorthand for a General_Category value
    { label: '\\P{Lu}', node: property({ negative: true }), regex: /^\P{Lu}$/u }, // negated property
    {
      label: '\\p{ASCII_Hex_Digit}',
      node: property({ name: 'ASCII_Hex_Digit', value: 'ASCII_Hex_Digit', shorthand: false, binary: true }),
      regex: /^\p{ASCII_Hex_Digit}$/u, // binary property
    },
    {
      label: '\\p{Script=Greek}',
      node: property({ name: 'Script', value: 'Greek', shorthand: false }),
      regex: /^\p{Script=Greek}$/u, // name=value property
    },
  ];
  const extraParameters = fc.constantFrom(...properties);

  it('should return the same instance when asked twice for the same property', () => {
    // Arrange / Act
    const arbA = unicodePropertyArbitrary(property({}));
    const arbB = unicodePropertyArbitrary(property({}));

    // Assert
    expect(arbB).toBe(arbA);
  });

  it('should not share instances between a property and its negation', () => {
    // Arrange / Act
    const arb = unicodePropertyArbitrary(property({}));
    const negatedArb = unicodePropertyArbitrary(property({ negative: true }));

    // Assert
    expect(negatedArb).not.toBe(arb);
  });

  it('should throw when no character matches the property', () => {
    // Arrange
    const node = property({ name: 'Any', value: 'Any', negative: true, shorthand: false, binary: true });

    // Act / Assert
    expect(() => unicodePropertyArbitrary(node)).toThrowError('No character matches the Unicode property \\P{Any}');
  });

  it('should not scan code points again when asked twice for a property matching no character', () => {
    // Arrange
    const node = property({ name: 'Any', value: 'Any', negative: true, shorthand: false, binary: true });
    expect(() => unicodePropertyArbitrary(node)).toThrowError('No character matches the Unicode property \\P{Any}');
    // Scanning calls String.fromCodePoint once per code point, we count these calls without recording them
    const originalFromCodePoint = String.fromCodePoint;
    let numFromCodePointCalls = 0;
    String.fromCodePoint = (...codePoints: number[]) => {
      ++numFromCodePointCalls;
      return originalFromCodePoint(...codePoints);
    };

    try {
      // Act / Assert
      expect(() => unicodePropertyArbitrary(node)).toThrowError('No character matches the Unicode property \\P{Any}');
      expect(numFromCodePointCalls).toBe(0);
    } finally {
      String.fromCodePoint = originalFromCodePoint;
    }
  });

  it.each([
    { label: 'non-string value', value: 65 },
    { label: 'empty string', value: '' },
    { label: 'two characters', value: 'AB' },
    { label: 'character outside of the property', value: 'a' },
  ])('should reject $label in canShrinkWithoutContext', ({ value }) => {
    // Arrange
    const arb = unicodePropertyArbitrary(property({}));

    // Act / Assert
    expect(arb.canShrinkWithoutContext(value)).toBe(false);
  });

  it('should accept characters of the property outside the BMP in canShrinkWithoutContext', () => {
    // Arrange
    const arb = unicodePropertyArbitrary(property({}));

    // Act / Assert
    expect(arb.canShrinkWithoutContext('𝐀')).toBe(true); // U+1D400, MATHEMATICAL BOLD CAPITAL A
  });

  it('should produce the same values given the same seed', async () => {
    await assertProduceSameValueGivenSameSeed(({ node }) => unicodePropertyArbitrary(node), { extraParameters });
  });

  it('should only produce characters matching the property', async () => {
    await assertProduceCorrectValues(
      ({ node }) => unicodePropertyArbitrary(node),
      (value, { regex }) => regex.test(value),
      { extraParameters },
    );
  });

  it('should produce values seen as shrinkable without any context', async () => {
    await assertProduceValuesShrinkableWithoutContext(({ node }) => unicodePropertyArbitrary(node), {
      extraParameters,
    });
  });

  it('should be able to shrink to the same values without initial context', async () => {
    await assertShrinkProducesSameValueWithoutInitialContext(({ node }) => unicodePropertyArbitrary(node), {
      extraParameters,
    });
  });
});
