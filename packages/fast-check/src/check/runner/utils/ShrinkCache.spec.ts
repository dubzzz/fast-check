import { describe, it, expect } from 'vitest';
import { ShrinkCache } from './ShrinkCache.js';

describe('ShrinkCache', () => {
  it('should only know the keys added to it', () => {
    // Arrange
    const cache = new ShrinkCache();

    // Act
    cache.add(1);
    cache.add(2);

    // Assert
    expect(cache.has(1)).toBe(true);
    expect(cache.has(2)).toBe(true);
    expect(cache.has(3)).toBe(false);
  });

  it('should know the 512 most recently added keys', () => {
    // Arrange
    const cache = new ShrinkCache();

    // Act
    for (let key = 0; key !== 2000; ++key) {
      cache.add(key);
    }

    // Assert
    for (let key = 1999; key !== 1999 - 512; --key) {
      expect(cache.has(key)).toBe(true);
    }
  });

  it('should forget the keys added more than 1024 keys ago', () => {
    // Arrange
    const cache = new ShrinkCache();

    // Act
    for (let key = 0; key !== 2000; ++key) {
      cache.add(key);
    }

    // Assert
    for (let key = 0; key !== 2000 - 1024; ++key) {
      expect(cache.has(key)).toBe(false);
    }
  });

  it('should keep the keys it used recently', () => {
    // Arrange
    const cache = new ShrinkCache();
    for (let key = 0; key !== 1024; ++key) {
      cache.add(key);
    }

    // Act
    const knowsFirstKey = cache.has(0);
    for (let key = 1024; key !== 1024 + 511; ++key) {
      cache.add(key);
    }

    // Assert
    expect(knowsFirstKey).toBe(true);
    expect(cache.has(0)).toBe(true);
    expect(cache.has(1)).toBe(false);
  });
});
