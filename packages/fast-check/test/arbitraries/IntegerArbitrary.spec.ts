import { describe, it, expect } from 'vitest';
import * as fc from '../../src/fast-check.js';
import { assertAndGetRunDetails } from '../__test-helpers__/AssertAndGetRunDetails.js';
import { seed } from '../seed.js';

describe(`IntegerArbitrary (seed: ${seed})`, () => {
  describe('integer', () => {
    it('Should generate integer within the range', async () => {
      const out = await assertAndGetRunDetails(
        fc.property(fc.integer({ min: -42, max: -10 }), (v: number) => -42 <= v && v <= -10),
        { seed: seed },
      );
      expect(out.failed).toBe(false);
    });
    it('Should shrink integer with strictly negative range', async () => {
      const out = await assertAndGetRunDetails(
        fc.property(fc.integer({ min: -1000, max: -10 }), (v: number) => v > -100),
        { seed: seed },
      );
      expect(out.failed).toBe(true);
      expect(out.counterexample).toEqual([-100]);
    });
  });
  describe('nat', () => {
    it('Should generate natural numbers', async () => {
      const out = await assertAndGetRunDetails(
        fc.property(fc.nat(), (v: number) => v >= 0),
        { seed: seed },
      );
      expect(out.failed).toBe(false);
    });
    it('Should shrink natural number', async () => {
      const out = await assertAndGetRunDetails(
        fc.property(fc.nat(), (v: number) => v < 100),
        { seed: seed },
      );
      expect(out.failed).toBe(true);
      expect(out.counterexample).toEqual([100]);
    });
    it('Should shrink a large natural number to a small failing one in few runs', async () => {
      let failed = false;
      let numShrinkRuns = 0;
      const out = await assertAndGetRunDetails(
        fc.property(fc.noBias(fc.maxSafeNat()), (v: number) => {
          if (failed) ++numShrinkRuns;
          failed = failed || v >= 1000;
          return v < 1000;
        }),
        { seed: seed },
      );
      expect(out.failed).toBe(true);
      expect(out.counterexample).toEqual([1000]);
      // Bisecting on the value alone takes about one run per bit of the first failing value (53 bits here)
      expect(numShrinkRuns).toBeLessThanOrEqual(30);
    });
    it('Should detect overflow', async () => {
      const out = await assertAndGetRunDetails(
        fc.property(
          fc.nat(Number.MAX_SAFE_INTEGER),
          fc.nat(Number.MAX_SAFE_INTEGER),
          (a: number, b: number) => a + b !== a + b + 1,
        ),
      );
      expect(out.failed).toBe(true);
    });
  });
});
