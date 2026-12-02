import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { reserveName, reserveNameWithSuffix } from './names.js';

describe('reserveName', () => {
  it.each([
    { taken: [], expected: 'result' },
    { taken: ['result', 'result3'], expected: 'result2' },
    { taken: ['result', 'result2', 'result3'], expected: 'result4' },
  ] as const)('should reserve an available name with $taken already taken', ({ taken, expected }) => {
    // Arrange
    const names = new Set<string>(taken);

    // Act
    const name = reserveName(names, 'result');

    // Assert
    expect(name).toBe(expected);
    expect(names).toEqual(new Set([...taken, expected]));
  });

  it('should reserve a fresh name and remember it across repeated edits', async () => {
    await fc.assert(
      fc.property(
        fc.string(),
        fc.array(fc.string()),
        fc.array(fc.constant(null), { minLength: 1 }).map((edits) => edits.length),
        (base, taken, edits) => {
          // Arrange
          const names = new Set([...taken, base]);
          const original = new Set(names);

          // Act
          const reserved = Array.from({ length: edits }, () => reserveName(names, base));

          // Assert
          expect(new Set(reserved).size).toBe(edits);
          expect(reserved.every((name) => !original.has(name))).toBe(true);
          expect(names).toEqual(new Set([...original, ...reserved]));
        },
      ),
    );
  });
});

describe('reserveNameWithSuffix', () => {
  it('should extend the name until a suffix makes it available', () => {
    // Arrange
    const names = new Set(['result', 'resultFactory']);

    // Act
    const name = reserveNameWithSuffix(names, 'result', 'Factory');

    // Assert
    expect(name).toBe('resultFactoryFactory');
    expect(names.has(name)).toBe(true);
  });

  it('should reserve a fresh name for any non-empty suffix', async () => {
    await fc.assert(
      fc.property(fc.string(), fc.string({ minLength: 1 }), fc.array(fc.string()), (base, suffix, taken) => {
        // Arrange
        const names = new Set([...taken, base, base + suffix]);
        const original = new Set(names);

        // Act
        const name = reserveNameWithSuffix(names, base, suffix);

        // Assert
        expect(original.has(name)).toBe(false);
        expect(names).toEqual(new Set([...original, name]));
      }),
    );
  });
});
