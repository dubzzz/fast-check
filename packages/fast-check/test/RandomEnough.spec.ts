import { describe, it, expect } from 'vitest';
import * as fc from '../src/fast-check.js';
import { seed } from './seed.js';

describe(`RandomEnough (seed: ${seed})`, () => {
  it('should not repeat values when noBias enabled', async () => {
    const alreadySeenValues = new Set<string>();
    const allEmails = await fc.sample(fc.noBias(fc.tuple(fc.emailAddress(), fc.emailAddress())), { seed });
    for (const [, email] of allEmails) {
      if (alreadySeenValues.has(email)) {
        throw new Error(`email ${email} has already been seen`);
      }
      alreadySeenValues.add(email);
    }
  });
  it('should not repeat values across arbitraries of a tuple when noBias enabled', async () => {
    const alreadySeenValues = new Set<string>();
    const allEmails = await fc.sample(fc.noBias(fc.tuple(fc.emailAddress(), fc.emailAddress())), { seed });
    for (const [emailA, emailB] of allEmails) {
      if (alreadySeenValues.has(emailA)) {
        throw new Error(`emailA ${emailA} has already been seen`);
      }
      if (alreadySeenValues.has(emailB)) {
        throw new Error(`emailB ${emailB} has already been seen`);
      }
      alreadySeenValues.add(emailA);
      alreadySeenValues.add(emailB);
    }
  });
  it('should not repeat values between two consecutive sequences', async () => {
    const [seqA, seqB] = await fc.sample(fc.noBias(fc.array(fc.integer(), { minLength: 1000, maxLength: 1000 })), {
      seed,
      numRuns: 2,
    });
    const numIdenticalValues = seqA.reduce((acc, item) => {
      return seqB.includes(item) ? acc + 1 : acc;
    }, 0);

    // Given the two generated arrays contain values equiprobably taken from the range -2**31 to 2**31-1
    // The probability to have one value of seqA in seqB is:
    // P(N = 1k) = 1 - ((2**32 - N) / 2**32) * ... * ((2**32 - N) / 2**32)    {N times}
    //           = 0.023280356780186473 %
    //           = 1 over 4300
    // Python code: >>> N = 1000 ; print(1 - (2**32 - N)**N / (2**(32*N)))
    expect(numIdenticalValues).toBeLessThanOrEqual(5);
  });
  it.each<{ name: string; pick: fc.Arbitrary<() => boolean | Promise<boolean>> }>([
    { name: 'scheduler', pick: fc.scheduler().map((s) => () => isFirstTaskResolvedFirst(s)) },
    { name: 'gen', pick: fc.gen().map((g) => () => g(fc.boolean)) },
    { name: 'iterator', pick: fc.iterator(fc.boolean(), { minLength: 1 }).map((it) => () => it.next().value!) },
  ])('should not link the values following $name to the ones it produces', async ({ pick }) => {
    const seenCombinations = new Set<string>();
    await fc.assert(
      fc.property(pick, fc.boolean(), pick, async (pickA, value, pickB) => {
        seenCombinations.add([await pickA(), value, await pickB()].join());
      }),
      { seed, numRuns: 1000 },
    );
    // Each of the 8 combinations has 1 chance over 8 to be selected by each run,
    // thus the probability to miss at least one of them is lower than: 8 * (7/8)**1000 = 8e-58
    expect(seenCombinations.size).toBe(8);
  });
});

// Helpers

async function isFirstTaskResolvedFirst(s: fc.Scheduler): Promise<boolean> {
  const resolved: number[] = [];
  s.schedule(Promise.resolve(1)).then((id) => resolved.push(id));
  s.schedule(Promise.resolve(2)).then((id) => resolved.push(id));
  await s.waitIdle();
  return resolved[0] === 1;
}
