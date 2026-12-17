import { describe, it, expect } from 'vitest';
import * as fc from '../../src/fast-check.js';
import { assertAndGetRunDetails } from '../__test-helpers__/AssertAndGetRunDetails.js';
import { seed } from '../seed.js';

const src = [1, 25, 42, 0, -12];

describe(`SubarrayArbitrary (seed: ${seed})`, () => {
  describe('subarray', () => {
    it('Should not re-order the values', async () => {
      await fc.assert(
        fc.property(fc.subarray(src), (arr: number[]) => {
          const correspondingIndexes = arr.map((v) => src.indexOf(v));
          let prev = -1;
          for (const item of correspondingIndexes) {
            if (item <= prev) return false; // wrongly ordered or duplicated
            prev = item;
          }
          return true;
        }),
        { seed: seed },
      );
    });
    it('Should be able to shrink to the minimal counterexample', async () => {
      const out = await assertAndGetRunDetails(
        fc.property(fc.subarray(src), (arr: number[]) => arr.indexOf(src[0]) === -1 || arr.indexOf(src[3]) === -1),
        { seed: seed },
      );
      expect(out.failed).toBe(true);
      expect(out.counterexample).toEqual([[src[0], src[3]]]);
    });
  });
  describe('shuffledSubarray', () => {
    it('Should be able to shrink to counterexample restricted to an inverted pair', async () => {
      const out = await assertAndGetRunDetails(
        fc.property(fc.shuffledSubarray(src), (arr: number[]) => {
          const correspondingIndexes = arr.map((v) => src.indexOf(v));
          let prev = -1;
          for (const item of correspondingIndexes) {
            if (item <= prev) return false; // wrongly ordered or duplicated
            prev = item;
          }
          return true;
        }),
        { seed: seed },
      );
      expect(out.failed).toBe(true);
      expect(out.counterexample![0]).toHaveLength(2);
      expect(src.indexOf(out.counterexample![0][0])).toBeGreaterThan(src.indexOf(out.counterexample![0][1]));
    });
    it('Should be able to shrink to a minimal counterexample when coupled to another shrinking value', async () => {
      // Removals that passed against a large threshold may fail once the threshold shrunk
      const items = [...Array(30)].map((_, i) => i);
      const sum = (arr: number[]) => arr.reduce((acc, v) => acc + v, 0);
      const predicate = (arr: number[], threshold: number) => !(threshold >= 40 && sum(arr) > threshold);
      await fc.assert(
        fc.asyncProperty(fc.integer(), async (innerSeed) => {
          const out = await assertAndGetRunDetails(fc.property(fc.shuffledSubarray(items), fc.nat(500), predicate), {
            seed: innerSeed,
          });
          expect(out.failed).toBe(true);
          const [arr, threshold] = out.counterexample!;
          for (let index = 0; index !== arr.length; ++index) {
            expect(predicate([...arr.slice(0, index), ...arr.slice(index + 1)], threshold)).toBe(true);
          }
        }),
        { seed: seed, numRuns: 50 },
      );
    });
  });
});
