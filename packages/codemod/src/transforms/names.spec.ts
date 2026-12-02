import { describe, expect, it } from 'vitest';
import { reserveName } from './names.js';

describe('reserveName', () => {
  it.each([
    [[], undefined, 'result'],
    [['result', 'result3'], undefined, 'result2'],
    [['result', 'result2', 'result3'], undefined, 'result4'],
    [['result', 'result_'], '_', 'result__'],
  ] as const)('should reserve an available name with %j already taken and suffix %s', (taken, suffix, expected) => {
    // Arrange
    const names = new Set<string>(taken);

    // Act
    const name = reserveName(names, 'result', suffix);

    // Assert
    expect(name).toBe(expected);
    expect(names).toEqual(new Set([...taken, expected]));
  });

  it('should avoid a name reserved by an earlier edit', () => {
    // Arrange
    const names = new Set(['result', 'result3']);
    const previous = reserveName(names, 'result');

    // Act
    const name = reserveName(names, 'result');

    // Assert
    expect(previous).toBe('result2');
    expect(name).toBe('result4');
  });
});
