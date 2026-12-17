import { describe, it, expect } from 'vitest';
import { mersenne } from 'pure-rand/generator/mersenne';
import * as fc from '../src/fast-check.js';
import { assertAndGetRunDetails } from './__test-helpers__/AssertAndGetRunDetails.js';
import { seed } from './seed.js';

// Fake commands
type Model = { counter: number };
type Real = unknown;
class IncBy implements fc.Command<Model, Real> {
  constructor(readonly v: number) {}
  check = (_m: Readonly<Model>) => true;
  run = (m: Model, _r: Real) => (m.counter += this.v);
  toString = () => `IncBy(${this.v})`;
}
class DecPosBy implements fc.Command<Model, Real> {
  constructor(readonly v: number) {}
  check = (m: Readonly<Model>) => m.counter > 0;
  run = (m: Model, _r: Real) => (m.counter -= this.v);
  toString = () => `DecPosBy(${this.v})`;
}
class AlwaysPos implements fc.Command<Model, Real> {
  check = (_m: Readonly<Model>) => true;
  run = (m: Model, _r: Real) => {
    if (m.counter < 0) throw new Error('counter is supposed to be always greater or equal to zero');
  };
  toString = () => `AlwaysPos()`;
}

describe(`ReplayCommands (seed: ${seed})`, () => {
  const buildProp = (replayPath?: string, mrng?: fc.Random) => {
    let alreadyFailed = false;
    let skipAllRuns = false;
    return fc.property(
      fc.commands(
        [fc.nat().map((v) => new IncBy(v)), fc.nat().map((v) => new DecPosBy(v)), fc.constant(new AlwaysPos())],
        {
          replayPath,
        },
      ),
      (cmds) => {
        if (alreadyFailed && mrng !== undefined) {
          // Simulate the behaviour of skipAllAfterTimeLimit
          skipAllRuns = skipAllRuns || mrng.nextInt(1, 20) === 1; // 5% chance to skip all runs
          fc.pre(!skipAllRuns);
        }
        try {
          fc.modelRun(() => ({ model: { counter: 0 }, real: {} }), cmds);
        } catch (err) {
          alreadyFailed = true;
          throw err;
        }
      },
    );
  };
  it('Should be able to replay commands by specifying replayPath in fc.commands', async () => {
    const out = await assertAndGetRunDetails(buildProp(), { seed: seed });
    expect(out.failed).toBe(true);

    const path = out.counterexamplePath!;
    const replayPath = /\/\*replayPath=['"](.*)['"]\*\//.exec(out.counterexample![0].toString())![1];

    const outReplayed = await assertAndGetRunDetails(buildProp(replayPath), { seed, path });
    expect(outReplayed.counterexamplePath).toEqual(out.counterexamplePath);
    expect(outReplayed.counterexample![0].toString()).toEqual(out.counterexample![0].toString());
    expect(outReplayed.numRuns).toEqual(1);
  });
  it('Should be able to replay commands declared next to other arguments by specifying replayPath in fc.commands', async () => {
    const buildPropWithOtherArgs = (replayPath?: string) =>
      fc.property(
        fc.nat(),
        fc.commands(
          [fc.nat().map((v) => new IncBy(v)), fc.nat().map((v) => new DecPosBy(v)), fc.constant(new AlwaysPos())],
          { replayPath },
        ),
        fc.nat(),
        fc.nat(),
        (threshold, cmds, _unusedA, _unusedB) => {
          if (threshold < 10) return;
          fc.modelRun(() => ({ model: { counter: 0 }, real: {} }), cmds);
        },
      );
    const out = await assertAndGetRunDetails(buildPropWithOtherArgs(), { seed: seed });
    expect(out.failed).toBe(true);

    const path = out.counterexamplePath!;
    const replayPath = /\/\*replayPath=['"](.*)['"]\*\//.exec(out.counterexample![1].toString())![1];

    const outReplayed = await assertAndGetRunDetails(buildPropWithOtherArgs(replayPath), { seed, path });
    expect(outReplayed.counterexamplePath).toEqual(out.counterexamplePath);
    expect(outReplayed.counterexample!.map(String)).toEqual(out.counterexample!.map(String));
    expect(outReplayed.numRuns).toEqual(1);
  });
  it('Should be able to resume a stopped run by specifying replayPath in fc.commands', async () => {
    const mrng = new fc.Random(mersenne(seed));
    const out = await assertAndGetRunDetails(buildProp(undefined, mrng), { seed: seed });
    expect(out.failed).toBe(true);

    const path = out.counterexamplePath!;
    const replayPath = /\/\*replayPath=['"](.*)['"]\*\//.exec(out.counterexample![0].toString())![1];

    const outReplayed = await assertAndGetRunDetails(buildProp(replayPath), { seed, path });
    expect(outReplayed.counterexamplePath).toContain(out.counterexamplePath);
    expect(outReplayed.counterexamplePath!.startsWith(out.counterexamplePath!)).toBe(true);
  });
});
