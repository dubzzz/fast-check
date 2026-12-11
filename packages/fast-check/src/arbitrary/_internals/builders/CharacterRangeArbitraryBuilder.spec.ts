import { describe, it, expect, vi } from 'vitest';
import * as fc from 'fast-check';
import { getOrCreateAlphaNumericPercentArbitrary } from './CharacterRangeArbitraryBuilder.js';
import { declareCleaningHooksForSpies } from '../../__test-helpers__/SpyCleaner.js';

function decodesToOneCodePoint(value: string): boolean {
  try {
    return [...decodeURIComponent(value)].length === 1;
  } catch {
    return false;
  }
}

describe('getOrCreateAlphaNumericPercentArbitrary', () => {
  declareCleaningHooksForSpies();

  it('should be able to shrink without context the escape sequence of any code point, whatever the case', async () => {
    await fc.assert(
      fc.property(
        // One range per kind of UTF-8 encoding (RFC 3629): 1 byte, 2 bytes, E0, E1-EC, ED, EE-EF, F0, F1-F3, F4
        fc.oneof(
          ...[
            [0x0000, 0x007f],
            [0x0080, 0x07ff],
            [0x0800, 0x0fff],
            [0x1000, 0xcfff],
            [0xd000, 0xd7ff],
            [0xe000, 0xffff],
            [0x10000, 0x3ffff],
            [0x40000, 0xfffff],
            [0x100000, 0x10ffff],
          ].map(([min, max]) => fc.integer({ min, max })),
        ),
        fc.boolean(),
        (codePoint, upperCase) => {
          // Arrange
          const arb = getOrCreateAlphaNumericPercentArbitrary('');
          const bytes = [...new TextEncoder().encode(String.fromCodePoint(codePoint))];
          const escaped = bytes.map((b) => `%${b.toString(16).padStart(2, '0')}`).join('');

          // Act / Assert
          expect(arb.canShrinkWithoutContext(upperCase ? escaped.toUpperCase() : escaped)).toBe(true);
        },
      ),
    );
  });

  it('should be able to shrink without context escaped values if and only if decodeURIComponent turns them into one code point', async () => {
    const hexDigit = fc.constantFrom(...'0123456789abcdefABCDEF');
    const byteLike = fc.oneof(
      fc.tuple(fc.constantFrom('0', '7', '8', '9', 'a', 'b', 'c', 'd', 'e', 'f', 'F'), hexDigit).map(([a, b]) => a + b),
      fc.tuple(hexDigit, hexDigit).map(([a, b]) => a + b),
      fc.constantFrom('', '0', 'g0', '%'), // malformed escapes
    );
    await fc.assert(
      fc.property(
        fc.array(fc.oneof({ weight: 5, arbitrary: byteLike.map((b) => `%${b}`) }, fc.constantFrom('a', 'é', '%')), {
          minLength: 1,
          maxLength: 5,
        }),
        (chunks) => {
          // Arrange
          const arb = getOrCreateAlphaNumericPercentArbitrary('');
          const value = chunks.join('');
          fc.pre(value.includes('%'));
          const expected = decodesToOneCodePoint(value);
          const decodeURIComponentSpy = vi.spyOn(globalThis, 'decodeURIComponent');

          // Act
          const out = arb.canShrinkWithoutContext(value);

          // Assert
          expect(out).toBe(expected);
          expect(decodeURIComponentSpy.mock.results.every((r) => r.type === 'return')).toBe(true);
        },
      ),
    );
  });

  it.each`
    rawValue          | expected
    ${'%'}            | ${false}
    ${'%4'}           | ${false}
    ${'%41'}          | ${true}
    ${'%e2%82%ac'}    | ${true}
    ${'%E2%82%AC'}    | ${true}
    ${'%E2%82'}       | ${false}
    ${'%E2%82%AC%41'} | ${false}
    ${'%C3%41'}       | ${false}
    ${'%C0%80'}       | ${false}
    ${'%E0%80%80'}    | ${false}
    ${'%E0%9F%BF'}    | ${false}
    ${'%ED%A0%80'}    | ${false}
    ${'%F0%80%80%80'} | ${false}
    ${'%F4%8F%BF%BF'} | ${true}
    ${'%F4%90%80%80'} | ${false}
    ${'a%41'}         | ${false}
    ${'a'}            | ${true}
  `('should answer $expected when asked if it can shrink $rawValue without context', ({ rawValue, expected }) => {
    // Arrange
    const arb = getOrCreateAlphaNumericPercentArbitrary('');
    const decodeURIComponentSpy = vi.spyOn(globalThis, 'decodeURIComponent');

    // Act
    const out = arb.canShrinkWithoutContext(rawValue);

    // Assert
    expect(out).toBe(expected);
    expect(decodeURIComponentSpy.mock.results.every((r) => r.type === 'return')).toBe(true);
  });
});
