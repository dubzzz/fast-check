import { describe, it, expect } from 'vitest';
import * as fc from '../../src/fast-check.js';
import { assertAndGetRunDetails } from '../__test-helpers__/AssertAndGetRunDetails.js';
import { seed } from '../seed.js';

describe(`TupleArbitrary (seed: ${seed})`, () => {
  describe('tuple', () => {
    it('Should shrink on tuple2', async () => {
      const out = await assertAndGetRunDetails(
        fc.property(fc.tuple(fc.nat(), fc.nat()), (v: [number, number]) => v[0] < 100 || v[1] < 50),
        { seed: seed },
      );
      expect(out.failed).toBe(true);
      expect(out.counterexample).toEqual([[100, 50]]);
    });
    it('Should resume shrinking from the last shrunk item', async () => {
      const executions: Execution[] = [];
      const out = await assertAndGetRunDetails(
        fc.property(fc.tuple(fc.nat(), fc.nat(), fc.nat()), (t) => recordExecution(executions, t)),
        { seed: seed },
      );
      expect(out.failed).toBe(true);
      expectShrinkToResumeFromLastShrunkItem(executions);
    });
  });
  describe('property', () => {
    it('Should resume shrinking from the last shrunk argument', async () => {
      const executions: Execution[] = [];
      const out = await assertAndGetRunDetails(
        fc.property(fc.nat(), fc.nat(), fc.nat(), (a, b, c) => recordExecution(executions, [a, b, c])),
        { seed: seed },
      );
      expect(out.failed).toBe(true);
      expectShrinkToResumeFromLastShrunkItem(executions);
    });
  });
});

// Helpers

type Execution = { value: number[]; failed: boolean };

function recordExecution(executions: Execution[], value: number[]): boolean {
  const failed = value.every((v) => v >= 10);
  executions.push({ value, failed });
  return !failed;
}

function expectShrinkToResumeFromLastShrunkItem(executions: Execution[]): void {
  // Each candidate changes one item of the last failing value. After a failing candidate,
  // the next ones change its item first, then the items after it, then the items before it.
  const firstFailure = executions.findIndex((e) => e.failed);
  let counterexample = executions[firstFailure].value;
  let resumeAt = 0;
  let lastOffset = 0;
  for (const { value, failed } of executions.slice(firstFailure + 1)) {
    const changed = [0, 1, 2].filter((idx) => value[idx] !== counterexample[idx]);
    expect(changed).toHaveLength(1);
    const offset = (changed[0] - resumeAt + 3) % 3;
    expect(offset).toBeGreaterThanOrEqual(lastOffset);
    lastOffset = offset;
    if (failed) {
      counterexample = value;
      resumeAt = changed[0];
      lastOffset = 0;
    }
  }
  expect(counterexample).toEqual([10, 10, 10]);
}
