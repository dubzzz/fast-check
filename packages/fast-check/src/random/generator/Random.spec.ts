import { describe, it, expect } from 'vitest';
import { xorshift128plus } from 'pure-rand/generator/xorshift128plus';
import * as fc from 'fast-check';

import { Random } from './Random.js';

const MAX_SIZE = 2048;
describe('Random', () => {
  describe('nextInt', () => {
    it('Should produce values within the range', async () =>
      await fc.assert(
        fc.property(fc.integer(), fc.integer(), fc.integer(), fc.nat(MAX_SIZE), (seed, a, b, num) => {
          const mrng = new Random(xorshift128plus(seed));
          const min = a < b ? a : b;
          const max = a < b ? b : a;
          for (let idx = 0; idx !== num; ++idx) {
            const v = mrng.nextInt(min, max);
            if (min > v || max < v) return false;
          }
          return true;
        }),
      ));
    it('Should produce the same sequences given same seeds', async () =>
      await fc.assert(
        fc.property(fc.integer(), fc.nat(MAX_SIZE), (seed, num) => {
          const mrng1 = new Random(xorshift128plus(seed));
          const mrng2 = new Random(xorshift128plus(seed));
          for (let idx = 0; idx !== num; ++idx)
            if (mrng1.nextInt(-0x80000000, 0x7fffffff) !== mrng2.nextInt(-0x80000000, 0x7fffffff)) return false;
          return true;
        }),
      ));
  });
  describe('clone', () => {
    it('Should produce the same sequences', async () =>
      await fc.assert(
        fc.property(fc.integer(), fc.nat(MAX_SIZE), (seed, num) => {
          const mrng1 = new Random(xorshift128plus(seed));
          const mrng2 = mrng1.clone();
          for (let idx = 0; idx !== num; ++idx)
            if (mrng1.nextInt(-0x80000000, 0x7fffffff) !== mrng2.nextInt(-0x80000000, 0x7fffffff)) return false;
          return true;
        }),
      ));
  });
  describe('split', () => {
    const pullMany = (mrng: Random, num: number) => [...Array(num)].map(() => mrng.nextInt(-0x80000000, 0x7fffffff));

    it('Should hand over the current sequence to the returned instance', async () =>
      await fc.assert(
        fc.property(fc.integer(), fc.nat(MAX_SIZE), fc.nat(MAX_SIZE), (seed, numBefore, num) => {
          const mrng = new Random(xorshift128plus(seed));
          const mrngNoSplit = new Random(xorshift128plus(seed));
          pullMany(mrng, numBefore);
          pullMany(mrngNoSplit, numBefore);
          const mrngSplit = mrng.split();
          pullMany(mrng, num); // no impact on the sequence of mrngSplit
          expect(pullMany(mrngSplit, num)).toEqual(pullMany(mrngNoSplit, num));
        }),
      ));
    it('Should not link the values of the new sequence to the ones handed over', async () =>
      await fc.assert(
        fc.property(fc.integer(), (seed) => {
          const seenCombinations = new Set<string>();
          const rng = xorshift128plus(seed);
          for (let run = 0; run !== 1000; ++run) {
            rng.jump();
            const mrng = new Random(rng);
            const mrngSplit = mrng.split();
            const bits = [...pullMany(mrngSplit, 4), ...pullMany(mrng, 1)].map((v) => v & 1);
            seenCombinations.add(bits.join(''));
          }
          // 32 combinations: the probability to miss at least one of them is lower than 32 * (31/32)**1000 = 5e-13
          expect(seenCombinations.size).toBe(32);
        }),
      ));
    it('Should move to a sequence not overlapping with the one handed over or the one of the next run', async () =>
      await fc.assert(
        fc.property(fc.integer(), (seed) => {
          const rng = xorshift128plus(seed);
          const mrng = new Random(rng);
          rng.jump(); // how runners move from one run to the next one
          const mrngNextRun = new Random(rng);
          const mrngSplit = mrng.split();
          const values = [mrng, mrngSplit, mrngNextRun].map((r) => new Set(pullMany(r, 100)));
          // Two unrelated sequences may share a few values but only by accident
          expect(values[0].intersection(values[1]).size).toBeLessThan(5);
          expect(values[0].intersection(values[2]).size).toBeLessThan(5);
        }),
      ));
    it('Should produce the same sequences given same seeds', async () =>
      await fc.assert(
        fc.property(fc.integer(), fc.nat(MAX_SIZE), (seed, num) => {
          const mrng1 = new Random(xorshift128plus(seed));
          const mrng2 = new Random(xorshift128plus(seed));
          mrng1.split();
          mrng2.split();
          expect(pullMany(mrng1, num)).toEqual(pullMany(mrng2, num));
        }),
      ));
  });
});
