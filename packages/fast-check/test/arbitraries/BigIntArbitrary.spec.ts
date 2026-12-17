import { describe, it, expect } from 'vitest';
import * as fc from '../../src/fast-check.js';
import { assertAndGetRunDetails } from '../__test-helpers__/AssertAndGetRunDetails.js';
import { seed } from '../seed.js';

declare function BigInt(n: number | bigint | string): bigint;

function bigInt1030() {
  const n = 1030;
  const min = -1n << BigInt(n - 1);
  const max = (1n << BigInt(n - 1)) - 1n;
  return fc.bigInt({ min, max });
}

describe(`BigIntArbitrary (seed: ${seed})`, () => {
  describe('bigInt', () => {
    it('Should shrink a large bigint to a small failing one in few runs', async () => {
      let failed = false;
      let numShrinkRuns = 0;
      const out = await assertAndGetRunDetails(
        fc.property(fc.noBias(fc.bigInt({ min: 0n, max: 1n << 128n })), (v) => {
          if (failed) ++numShrinkRuns;
          failed = failed || v >= 1000n;
          return v < 1000n;
        }),
        { seed: seed },
      );
      expect(out.failed).toBe(true);
      expect(out.counterexample).toEqual([1000n]);
      // Bisecting on the value alone takes about one run per bit of the first failing value (128 bits here)
      expect(numShrinkRuns).toBeLessThanOrEqual(30);
    });
  });
  describe('bitIntN', () => {
    it('Should be able to generate bigint above the highest positive double', async () => {
      const out = await assertAndGetRunDetails(
        fc.property(bigInt1030(), (v) => Number(v) !== Number.POSITIVE_INFINITY),
        { seed: seed },
      );
      expect(out.failed).toBe(true);

      const bInt = out.counterexample![0];
      expect(Number(bInt)).toBe(Number.POSITIVE_INFINITY);
      expect(Number(bInt - 1n)).not.toBe(Number.POSITIVE_INFINITY);
    });
    it('Should be able to generate bigint below the smallest negative double', async () => {
      const out = await assertAndGetRunDetails(
        fc.property(bigInt1030(), (v) => Number(v) !== Number.NEGATIVE_INFINITY),
        { seed: seed },
      );
      expect(out.failed).toBe(true);

      const bInt = out.counterexample![0];
      expect(Number(bInt)).toBe(Number.NEGATIVE_INFINITY);
      expect(Number(bInt + 1n)).not.toBe(Number.NEGATIVE_INFINITY);
    });
    it('Should be able to generate small bigint (relatively to maximal bigint asked)', async () => {
      const out = await assertAndGetRunDetails(
        fc.property(bigInt1030(), (v) => Number(v) < Number.MIN_SAFE_INTEGER || Number(v) > Number.MAX_SAFE_INTEGER),
        { seed: seed },
      );
      expect(out.failed).toBe(true);
      expect(out.counterexample![0]).toEqual(0n);
      // Remark: Values, v, satisfying: v >= Number.MIN_SAFE_INTEGER && v <= Number.MAX_SAFE_INTEGER are pretty improbable in theory
      //         as they have only ~2**54 chances over 2**1030 to be generated (around 2e-292 % of the generated values).
      //         With bias enabled (default), they could be generated more often than expected leading to a better
      //         discovery of close to zero issues.
    });
    it('Should be able to generate close to min or max bigints (relatively to the asked range)', async () => {
      const out = await assertAndGetRunDetails(
        fc.property(bigInt1030(), (v) => v >= (-1n << BigInt(1030 - 1)) + 500n && v <= (1n << BigInt(1030 - 1)) - 500n),
        { seed: seed },
      );
      expect(out.failed).toBe(true); // It found something quite close to min/max
      // Remark: Values, v, satisfying: v < min - 500n || v > max + 500n are pretty improbable in theory
      //         as they have only 1000 chances over 2**1030 to be generated (around 8e-310 % of the generated values).
      //         With bias enabled (default), they could be generated more often than expected leading to a better
      //         discovery of boundaries issues.
    });
    it('Should not be able to generate small bigint if not biased (very improbable)', async () => {
      const out = await assertAndGetRunDetails(
        fc.property(
          fc.noBias(bigInt1030()),
          (v) => Number(v) < Number.MIN_SAFE_INTEGER || Number(v) > Number.MAX_SAFE_INTEGER,
        ),
        { seed: seed },
      );
      expect(out.failed).toBe(false);
    });
    it('Should not be able to generate close to min or max bigints if not biased (very improbable)', async () => {
      const out = await assertAndGetRunDetails(
        fc.property(
          fc.noBias(bigInt1030()),
          (v) => v >= (-1n << BigInt(1030 - 1)) + 500n && v <= (1n << BigInt(1030 - 1)) - 500n,
        ),
        { seed: seed },
      );
      expect(out.failed).toBe(false);
    });
  });
});
