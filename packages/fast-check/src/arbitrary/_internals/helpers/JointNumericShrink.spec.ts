import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { jointNumericShrink } from './JointNumericShrink.js';
import type { NumericHandle } from './NumericHandle.js';
import { Value } from '../../../check/arbitrary/definition/Value.js';

describe('jointNumericShrink', () => {
  it('should move all the values by the same amount, starting by the biggest possible move', () => {
    // Arrange
    const handles = [handleFor(110n, 100n), handleFor(35n, 10n)];

    // Act
    const moves = [...jointNumericShrink(handles, undefined)];

    // Assert
    expect(moves.map((m) => m.moved.map((v) => v.value))).toEqual([
      [100n, 25n],
      [105n, 30n],
      [108n, 33n],
      [109n, 34n],
    ]);
  });

  it('should keep the sum of values moving towards their targets in opposite directions', () => {
    // Arrange
    const handles = [handleFor(7n, 0n), handleFor(-10n, 0n)];

    // Act
    const moves = [...jointNumericShrink(handles, undefined)];

    // Assert
    expect(moves.map((m) => m.moved.map((v) => v.value))).toEqual([
      [0n, -3n],
      [4n, -7n],
      [6n, -9n],
    ]);
  });

  it('should resume the search of the common move from the context of the move that has been kept', () => {
    // Arrange
    const firstMoves = [...jointNumericShrink([handleFor(116n, 100n), handleFor(140n, 100n)], undefined)];
    const kept = firstMoves[1]; // [108n, 132n]: we suppose that the move by 16n did not fail but the one by 8n did
    const keptValues = kept.moved.map((v) => v.value as bigint);

    // Act
    const moves = [
      ...jointNumericShrink([handleFor(keptValues[0], 100n), handleFor(keptValues[1], 100n)], kept.context),
    ];

    // Assert
    expect(keptValues).toEqual([108n, 132n]);
    expect(moves.map((m) => m.moved.map((v) => v.value))).toEqual([
      // no [100n, 124n]: it would be the same as the first move of the previous search, already known not to fail
      [104n, 128n],
      [106n, 130n],
      [107n, 131n],
    ]);
  });

  it('should not move anything when one of the values is already at its target', () => {
    // Arrange
    const handles = [handleFor(110n, 100n), handleFor(10n, 10n)];

    // Act
    const moves = [...jointNumericShrink(handles, undefined)];

    // Assert
    expect(moves).toEqual([]);
  });

  it('should only produce moves of the same amount, strictly towards the targets and never beyond them', () =>
    fc.assert(
      fc.property(
        fc.array(fc.record({ value: fc.bigInt(), target: fc.bigInt() }), { minLength: 1, maxLength: 5 }),
        fc.oneof(fc.constant(undefined), fc.bigInt(), fc.string()),
        (entries, context) => {
          // Arrange
          const handles = entries.map(({ value, target }) => handleFor(value, target));

          // Act
          const moves = [...jointNumericShrink(handles, context)];

          // Assert
          for (const { moved } of moves) {
            const delta = abs(entries[0].value - (moved[0].value as bigint));
            for (let index = 0; index !== entries.length; ++index) {
              const { value, target } = entries[index];
              const movedValue = moved[index].value as bigint;
              expect(abs(value - movedValue)).toBe(delta);
              expect(abs(movedValue - target)).toBeLessThan(abs(value - target));
              expect([0n, sign(value - target)]).toContain(sign(movedValue - target));
            }
          }
        },
      ),
    ));
});

// Helpers

function abs(value: bigint): bigint {
  return value < 0n ? -value : value;
}

function sign(value: bigint): bigint {
  return value < 0n ? -1n : value > 0n ? 1n : 0n;
}

function handleFor(value: bigint, target: bigint): NumericHandle<bigint> {
  return {
    distance: abs(value - target),
    move: (delta) => new Value(value > target ? value - delta : value + delta, undefined),
  };
}
