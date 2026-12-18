import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { nextModeSelector } from './ModeSelector.js';
import { fakeRandom } from '../../__test-helpers__/RandomHelpers.js';

describe('nextModeSelector', () => {
  it('should derive a number between 0 (included) and 1 (excluded) from a single random draw', async () =>
    await fc.assert(
      fc.property(fc.integer({ min: 0, max: 0x3fffffff }), (drawn) => {
        // Arrange
        const { instance: mrng, nextInt } = fakeRandom();
        nextInt.mockReturnValueOnce(drawn);

        // Act
        const selector = nextModeSelector(mrng);

        // Assert
        expect(selector).toBeGreaterThanOrEqual(0);
        expect(selector).toBeLessThan(1);
        expect(selector * 0x40000000).toBe(drawn);
        expect(nextInt).toHaveBeenCalledTimes(1);
        expect(nextInt).toHaveBeenCalledWith(0, 0x3fffffff);
      }),
    ));
});
