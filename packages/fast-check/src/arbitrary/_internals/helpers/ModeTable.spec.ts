import { describe, it, expect, vi } from 'vitest';
import * as fc from 'fast-check';
import type { Mode } from './ModeTable.js';
import { bucketOf, ModeTable } from './ModeTable.js';
import { fakeRandom } from '../../__test-helpers__/RandomHelpers.js';

const positionArb = () => fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true });

/** Constant values are accepted by default */
const acceptAll = () => true;

describe('bucketOf', () => {
  it('should return the index of the bucket containing the position', async () =>
    await fc.assert(
      fc.property(positionArb(), fc.integer({ min: 1, max: 1000000 }), (position, numBuckets) => {
        // Arrange / Act
        const bucket = bucketOf(position, numBuckets);

        // Assert
        expect(Number.isInteger(bucket)).toBe(true);
        expect(bucket).toBeGreaterThanOrEqual(0);
        expect(bucket).toBeLessThan(numBuckets);
        expect(bucket).toBeLessThanOrEqual(position * numBuckets);
        expect(position * numBuckets).toBeLessThan(bucket + 1);
      }),
    ));
});

describe('ModeTable', () => {
  /** Positions received by the generators of the modes, by index of mode */
  type Received = { mode: number; position: number }[];

  /**
   * Modes producing their own index: generators for even indexes, constants for odd ones.
   * Generators record the position they received.
   */
  function modesFor(weights: number[], received: Received): Mode<undefined>[] {
    return weights.map((weight, index) =>
      index % 2 === 0
        ? {
            weight,
            generate: (_mrng, position) => {
              received.push({ mode: index, position });
              return index;
            },
          }
        : { weight, value: index },
    );
  }

  it('should select the mode owning the part of the range containing the selector', async () =>
    await fc.assert(
      fc.property(
        fc.array(fc.nat({ max: 100 }), { minLength: 1, maxLength: 20 }),
        fc.nat({ max: 100 }),
        positionArb(),
        (weights, legacyWeight, selector) => {
          // Arrange
          const totalWeight = weights.reduce((acc, w) => acc + w, legacyWeight);
          fc.pre(totalWeight > 0);
          const { instance: mrng } = fakeRandom();
          const received: Received = [];
          const table = new ModeTable(modesFor(weights, received), legacyWeight, acceptAll, undefined);

          // Act
          const out = table.next(mrng, selector, undefined);

          // Assert
          let start = 0;
          for (let index = 0; index !== weights.length; ++index) {
            const end = start + weights[index];
            if (selector * totalWeight >= start && selector * totalWeight < end) {
              // Selectors too close to the boundaries between two parts are not checked against rounding errors
              const margin = 1e-9 * totalWeight;
              if (selector * totalWeight - start > margin && end - selector * totalWeight > margin) {
                expect(out).toBe(index);
                if (index % 2 === 0) {
                  expect(received).toHaveLength(1);
                  expect(received[0].position).toBeCloseTo((selector * totalWeight - start) / weights[index], 6);
                } else {
                  expect(received).toHaveLength(0);
                }
              }
              return;
            }
            start = end;
          }
          // Remaining part belongs to the legacy mode
          if (selector * totalWeight - start > 1e-9 * totalWeight) {
            expect(out).toBe(undefined);
          }
        },
      ),
    ));

  it('should always give a position in range 0 (included) to 1 (excluded) to the selected mode', async () =>
    await fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 1, max: 100 }), { minLength: 1, maxLength: 20 }),
        positionArb(),
        (weights, selector) => {
          // Arrange
          const { instance: mrng } = fakeRandom();
          const received: Received = [];
          const generatorsOnly = weights.map((weight, index) => ({
            weight,
            generate: (_mrng: unknown, position: number) => {
              received.push({ mode: index, position });
              return index;
            },
          }));
          const table = new ModeTable<undefined>(generatorsOnly, 0, acceptAll, undefined);

          // Act
          const out = table.next(mrng, selector, undefined);

          // Assert
          expect(out).toBeDefined();
          expect(weights[out!]).toBeGreaterThan(0);
          expect(received).toHaveLength(1);
          expect(received[0].position).toBeGreaterThanOrEqual(0);
          expect(received[0].position).toBeLessThan(1);
        },
      ),
    ));

  it('should never select a mode having no weight', async () =>
    await fc.assert(
      fc.property(
        fc.array(fc.constantFrom(0, 1, 2), { minLength: 1, maxLength: 20 }),
        positionArb(),
        (weights, selector) => {
          // Arrange
          fc.pre(weights.some((w) => w > 0));
          const { instance: mrng } = fakeRandom();
          const table = new ModeTable(modesFor(weights, []), 0, acceptAll, undefined);

          // Act
          const out = table.next(mrng, selector, undefined);

          // Assert
          expect(out).toBeDefined();
          expect(weights[out!]).toBeGreaterThan(0);
        },
      ),
    ));

  it('should only produce constant values accepted by the range', async () =>
    await fc.assert(
      fc.property(fc.double(), fc.boolean(), positionArb(), (constant, accepted, selector) => {
        // Arrange
        const { instance: mrng } = fakeRandom();
        const isAccepted = vi.fn().mockReturnValue(accepted);
        const range = Symbol('range');
        const table = new ModeTable<symbol>([{ weight: 1, value: constant }], 0, isAccepted, undefined);

        // Act
        const out = table.next(mrng, selector, range);

        // Assert
        expect(isAccepted).toHaveBeenCalledWith(constant, range);
        if (accepted) {
          expect(Object.is(out, constant)).toBe(true);
        } else {
          expect(out).toBe(undefined);
        }
      }),
    ));

  it('should rely on the fallback table whenever the selected mode has no value', async () =>
    await fc.assert(
      fc.property(positionArb(), fc.boolean(), (selector, constantMode) => {
        // Arrange
        const { instance: mrng } = fakeRandom();
        const fallbackGenerate = vi.fn().mockReturnValue(42);
        const fallback = new ModeTable<undefined>([{ weight: 1, generate: fallbackGenerate }], 0, acceptAll, undefined);
        const mode: Mode<undefined> = constantMode ? { weight: 1, value: 0 } : { weight: 1, generate: () => undefined };
        const table = new ModeTable<undefined>([mode], 0, () => false, fallback);

        // Act
        const out = table.next(mrng, selector, undefined);

        // Assert
        expect(out).toBe(42);
        expect(fallbackGenerate).toHaveBeenCalledTimes(1);
        const position = fallbackGenerate.mock.calls[0][1];
        expect(position).toBeGreaterThanOrEqual(0);
        expect(position).toBeLessThan(1);
      }),
    ));

  it('should ask for the legacy mode whenever neither the selected mode nor the fallback table has a value', async () =>
    await fc.assert(
      fc.property(positionArb(), (selector) => {
        // Arrange
        const { instance: mrng } = fakeRandom();
        const fallback = new ModeTable<undefined>([{ weight: 1, generate: () => undefined }], 0, acceptAll, undefined);
        const table = new ModeTable<undefined>([{ weight: 1, generate: () => undefined }], 0, acceptAll, fallback);

        // Act
        const out = table.next(mrng, selector, undefined);

        // Assert
        expect(out).toBe(undefined);
      }),
    ));
});
