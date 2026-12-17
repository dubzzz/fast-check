import { describe, it, expect } from 'vitest';
import { AlwaysShrinkableArbitrary } from './AlwaysShrinkableArbitrary.js';
import { IntegerArbitrary } from './IntegerArbitrary.js';
import { UndefinedContextPlaceholder } from './helpers/NoUndefinedAsContext.js';
import { getNumericHandle, hasNumericHandle } from './helpers/NumericHandle.js';
import { fakeArbitrary } from '../__test-helpers__/ArbitraryHelpers.js';

describe('AlwaysShrinkableArbitrary', () => {
  describe('numericHandle', () => {
    it('should only provide numeric handles when the wrapped arbitrary does', () => {
      // Arrange
      const { instance: notNumeric } = fakeArbitrary();

      // Act / Assert
      expect(hasNumericHandle(new AlwaysShrinkableArbitrary(new IntegerArbitrary(0, 100)))).toBe(true);
      expect(hasNumericHandle(new AlwaysShrinkableArbitrary(notNumeric))).toBe(false);
    });

    it('should forward the numeric handles of the wrapped arbitrary and keep undefined contexts wrapped', () => {
      // Arrange
      const arb = new AlwaysShrinkableArbitrary(new IntegerArbitrary(0, 100));

      // Act
      const handle = getNumericHandle(arb, 42, UndefinedContextPlaceholder);
      const moved = handle!.move(2n);

      // Assert
      expect(handle!.distance).toBe(42n);
      expect(moved.value).toBe(40);
      expect(moved.context).toBe(UndefinedContextPlaceholder);
      expect([...arb.shrink(moved.value, moved.context)].map((v) => v.value)[0]).toBe(0);
    });

    it('should only provide numeric handles for values without context if the wrapped arbitrary can shrink them', () => {
      // Arrange
      const arb = new AlwaysShrinkableArbitrary(new IntegerArbitrary(0, 100));

      // Act / Assert
      expect(getNumericHandle(arb, 42, undefined)!.distance).toBe(42n);
      expect(getNumericHandle(arb, 500, undefined)).toBe(undefined);
      expect(getNumericHandle(arb, 'not a number' as unknown as number, undefined)).toBe(undefined);
    });
  });
});
