import { describe, it, expect } from 'vitest';
import { getOrCreateAlphaNumericPercentArbitrary } from './CharacterRangeArbitraryBuilder.js';

describe('getOrCreateAlphaNumericPercentArbitrary', () => {
  it.each(['a', 'Z', '0', '-', '%2F', '%20', '%2d', '%F0%9F%98%80'])('should accept %s as a unit', (value) => {
    // Arrange
    const arb = getOrCreateAlphaNumericPercentArbitrary('-');

    // Act / Assert
    expect(arb.canShrinkWithoutContext(value)).toBe(true);
  });

  it.each(['/', '?', '#', '\\', ' ', '%', '%zz', 'ab'])('should reject %s as a unit', (value) => {
    // Arrange
    const arb = getOrCreateAlphaNumericPercentArbitrary('-');

    // Act / Assert
    expect(arb.canShrinkWithoutContext(value)).toBe(false);
  });
});
