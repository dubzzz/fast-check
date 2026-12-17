import { describe, it, expect, vi } from 'vitest';
import { getNumericHandle, hasNumericHandle } from './NumericHandle.js';
import { fakeArbitrary } from '../../__test-helpers__/ArbitraryHelpers.js';
import { Value } from '../../../check/arbitrary/definition/Value.js';

describe('hasNumericHandle', () => {
  it('should be false for arbitraries not providing numeric handles', () => {
    // Arrange
    const { instance } = fakeArbitrary();

    // Act / Assert
    expect(hasNumericHandle(instance)).toBe(false);
  });

  it('should be true for arbitraries providing numeric handles', () => {
    // Arrange
    const { instance } = fakeArbitrary();
    const numericInstance = Object.assign(instance, { numericHandle: vi.fn() });

    // Act / Assert
    expect(hasNumericHandle(numericInstance)).toBe(true);
    expect(numericInstance.numericHandle).not.toHaveBeenCalled();
  });

  it.each([true, false])('should ask wrappers whether the arbitrary they wrap can provide them (%s)', (canHave) => {
    // Arrange
    const { instance } = fakeArbitrary();
    const canHaveNumericHandle = vi.fn().mockReturnValue(canHave);
    const wrapperInstance = Object.assign(instance, { numericHandle: vi.fn(), canHaveNumericHandle });

    // Act / Assert
    expect(hasNumericHandle(wrapperInstance)).toBe(canHave);
    expect(canHaveNumericHandle).toHaveBeenCalledTimes(1);
  });
});

describe('getNumericHandle', () => {
  it('should be undefined for arbitraries not providing numeric handles', () => {
    // Arrange
    const { instance } = fakeArbitrary();

    // Act / Assert
    expect(getNumericHandle(instance, 5, undefined)).toBe(undefined);
  });

  it('should ask the arbitrary for the handle of the value given its context', () => {
    // Arrange
    const { instance } = fakeArbitrary<number>();
    const handle = { distance: 5n, move: () => new Value(0, undefined) };
    const numericHandle = vi.fn().mockReturnValue(handle);
    const numericInstance = Object.assign(instance, { numericHandle });
    const context = Symbol();

    // Act
    const out = getNumericHandle(numericInstance, 5, context);

    // Assert
    expect(out).toBe(handle);
    expect(numericHandle).toHaveBeenCalledWith(5, context);
  });
});
