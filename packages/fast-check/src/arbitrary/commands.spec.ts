import { describe, it, expect } from 'vitest';
import { getNthOrLast, nil } from '../utils/iterator.js';
import * as fc from 'fast-check';
import { commands } from './commands.js';

import { xorshift128plus } from 'pure-rand/generator/xorshift128plus';
import type { Command } from '../check/model/command/Command.js';
import { Random } from '../random/generator/Random.js';
import { Arbitrary } from '../check/arbitrary/definition/Arbitrary.js';
import { Value } from '../check/arbitrary/definition/Value.js';
import { tuple } from './tuple.js';
import { nat } from './nat.js';
import { isStrictlySmallerArray } from './__test-helpers__/ArrayHelpers.js';

type Model = Record<string, unknown>;
type Real = unknown;
type Cmd = Command<Model, Real>;

const model: Model = Object.freeze({});
const real: Real = Object.freeze({});

describe('commands (bias)', () => {
  class RecordingCommandArbitrary extends Arbitrary<Cmd> {
    readonly receivedBiasFactors: (number | undefined)[] = [];
    generate(mrng: Random, biasFactor: number | undefined): Value<Cmd> {
      this.receivedBiasFactors.push(biasFactor);
      const id = mrng.nextInt(0, 1000);
      return new Value({ check: () => true, run: () => {}, toString: () => String(id) }, undefined);
    }
    canShrinkWithoutContext(_value: unknown): _value is Cmd {
      return false;
    }
    shrink(): IteratorObject<Value<Cmd>> {
      return nil;
    }
  }

  it.each([undefined, 2, 3])('should forward the bias factor %s to the arbitraries of commands', (biasFactor) => {
    // Arrange
    const commandArb = new RecordingCommandArbitrary();
    const commandsArb = commands([commandArb], { maxCommands: 50, size: 'max' });

    // Act
    for (let seed = 0; seed !== 20; ++seed) {
      commandsArb.generate(new Random(xorshift128plus(seed)), biasFactor);
    }

    // Assert
    expect(commandArb.receivedBiasFactors.length).toBeGreaterThan(0);
    expect(new Set(commandArb.receivedBiasFactors)).toEqual(new Set([biasFactor]));
  });

  it('should produce commands sharing the same argument when generated with bias', () => {
    // Arrange
    const keyCommandArb = fc
      .integer()
      .map((key): Cmd => ({ check: () => true, run: () => {}, toString: () => String(key) }));
    const commandsArb = commands([keyCommandArb], { maxCommands: 10 });

    // Act
    let withSharedKey = 0;
    for (let seed = 0; seed !== 100; ++seed) {
      const cmds = [...commandsArb.generate(new Random(xorshift128plus(seed)), 2).value];
      const keys = cmds.map((c) => String(c));
      if (new Set(keys).size !== keys.length) {
        withSharedKey += 1;
      }
    }

    // Assert
    // Without bias, two of these keys would only collide with probability ~1/2^32 per pair
    expect(withSharedKey).toBeGreaterThan(0);
  });
});

describe('commands (integration)', () => {
  function simulateCommands(cmds: Iterable<Cmd>): void {
    for (const c of cmds) {
      if (!c.check(model)) continue;
      try {
        c.run(model, real);
      } catch {
        return;
      }
    }
  }

  it('should generate a cloneable instance', async () => {
    await fc.assert(
      fc.property(fc.integer(), fc.option(fc.integer({ min: 2 }), { nil: undefined }), (seed, biasFactor) => {
        // Arrange
        const mrng = new Random(xorshift128plus(seed));
        const logOnCheck: { data: string[] } = { data: [] };

        // Act
        const commandsArb = commands([
          new FakeConstant(new SuccessCommand(logOnCheck)),
          new FakeConstant(new SkippedCommand(logOnCheck)),
          new FakeConstant(new FailureCommand(logOnCheck)),
        ]);
        const baseCommands = commandsArb.generate(mrng, biasFactor);

        // Assert
        return baseCommands.hasToBeCloned;
      }),
    );
  });
  it('should skip skipped commands on shrink', async () => {
    await fc.assert(
      fc.property(fc.integer(), fc.option(fc.integer({ min: 2 }), { nil: undefined }), (seed, biasFactor) => {
        // Arrange
        const mrng = new Random(xorshift128plus(seed));
        const logOnCheck: { data: string[] } = { data: [] };

        // Act
        const commandsArb = commands([
          new FakeConstant(new SuccessCommand(logOnCheck)),
          new FakeConstant(new SkippedCommand(logOnCheck)),
          new FakeConstant(new FailureCommand(logOnCheck)),
        ]);
        const baseCommands = commandsArb.generate(mrng, biasFactor);
        simulateCommands(baseCommands.value);

        // Assert
        const shrinks = commandsArb.shrink(baseCommands.value_, baseCommands.context);
        for (const shrunkCmds of shrinks) {
          logOnCheck.data = [];
          [...shrunkCmds.value].forEach((c) => c.check(model));
          expect(logOnCheck.data.every((e) => e !== 'skipped')).toBe(true);
        }
      }),
    );
  });

  it('should shrink with failure at the end', async () => {
    await fc.assert(
      fc.property(fc.integer(), fc.option(fc.integer({ min: 2 }), { nil: undefined }), (seed, biasFactor) => {
        // Arrange
        const mrng = new Random(xorshift128plus(seed));
        const logOnCheck: { data: string[] } = { data: [] };

        // Act
        const commandsArb = commands([
          new FakeConstant(new SuccessCommand(logOnCheck)),
          new FakeConstant(new SkippedCommand(logOnCheck)),
          new FakeConstant(new FailureCommand(logOnCheck)),
        ]);
        const baseCommands = commandsArb.generate(mrng, biasFactor);
        simulateCommands(baseCommands.value);
        fc.pre(logOnCheck.data[logOnCheck.data.length - 1] === 'failure');

        // Assert
        const shrinks = commandsArb.shrink(baseCommands.value_, baseCommands.context);
        for (const shrunkCmds of shrinks) {
          logOnCheck.data = [];
          [...shrunkCmds.value].forEach((c) => c.check(model));
          if (logOnCheck.data.length > 0) {
            // either empty or ending by the failure
            expect(logOnCheck.data[logOnCheck.data.length - 1]).toEqual('failure');
          }
        }
      }),
    );
  });

  it('should shrink with at most one failure and all successes', async () => {
    await fc.assert(
      fc.property(fc.integer(), fc.option(fc.integer({ min: 2 }), { nil: undefined }), (seed, biasFactor) => {
        // Arrange
        const mrng = new Random(xorshift128plus(seed));
        const logOnCheck: { data: string[] } = { data: [] };

        // Act
        const commandsArb = commands([
          new FakeConstant(new SuccessCommand(logOnCheck)),
          new FakeConstant(new SkippedCommand(logOnCheck)),
          new FakeConstant(new FailureCommand(logOnCheck)),
        ]);
        const baseCommands = commandsArb.generate(mrng, biasFactor);
        simulateCommands(baseCommands.value);

        // Assert
        const shrinks = commandsArb.shrink(baseCommands.value_, baseCommands.context);
        for (const shrunkCmds of shrinks) {
          logOnCheck.data = [];
          [...shrunkCmds.value].forEach((c) => c.check(model));
          expect(logOnCheck.data.every((e) => e === 'failure' || e === 'success')).toBe(true);
          expect(logOnCheck.data.filter((e) => e === 'failure').length <= 1).toBe(true);
        }
      }),
    );
  });

  it('should provide commands which have never run', async () => {
    const commandsArb = commands([new FakeConstant(new SuccessCommand({ data: [] }))], {
      disableReplayLog: true,
    });
    const manyArbsIncludingCommandsOne = tuple(nat(16), commandsArb, nat(16));
    const assertCommandsNotStarted = (value: Value<[number, Iterable<Cmd>, number]>) => {
      // Check the commands have never been executed
      // by checking the toString of the iterable is empty
      expect(String(value.value_[1])).toEqual('');
    };
    const startCommands = (value: Value<[number, Iterable<Cmd>, number]>) => {
      // Iterate over all the generated commands to run them all
      let ranOneCommand = false;
      for (const cmd of value.value_[1]) {
        ranOneCommand = true;
        cmd.run({}, {});
      }
      // Confirming that executing at least one command will make the toString of the iterable
      // not empty
      if (ranOneCommand) {
        expect(String(value.value_[1])).not.toEqual('');
      }
    };
    await fc.assert(
      fc.property(
        fc.noShrink(fc.integer()),
        fc.iterator(fc.nat(), { minLength: Number.POSITIVE_INFINITY }),
        fc.option(fc.integer({ min: 2 }), { nil: undefined }),
        (seed, shrinkPath, biasFactor) => {
          // Generate the first Value
          const it = shrinkPath[Symbol.iterator]();
          const mrng = new Random(xorshift128plus(seed));
          let currentValue: Value<[number, Iterable<Cmd>, number]> | null = manyArbsIncludingCommandsOne.generate(
            mrng,
            biasFactor,
          );

          // Check status and update first Value
          assertCommandsNotStarted(currentValue);
          startCommands(currentValue);

          // Traverse the shrink tree in order to detect already seen ids
          while (currentValue !== null) {
            currentValue = getNthOrLast(
              manyArbsIncludingCommandsOne.shrink(currentValue.value_, currentValue.context).map((nextValue) => {
                // Check nothing starting for the next one
                assertCommandsNotStarted(nextValue);
                // Start everything: not supposed to impact any other shrinkable
                startCommands(nextValue);
                return nextValue;
              }),
              it.next().value!, // shrinkPath never ends: minLength is +infinity
            );
          }
        },
      ),
    );
  });

  it('should shrink to smaller values', async () => {
    const commandsArb = commands([nat(3).map((id) => new SuccessIdCommand(id))]);
    await fc.assert(
      fc.property(
        fc.noShrink(fc.integer()),
        fc.iterator(fc.nat(), { minLength: Number.POSITIVE_INFINITY }),
        fc.option(fc.integer({ min: 2 }), { nil: undefined }),
        (seed, shrinkPath, biasFactor) => {
          // Generate the first Value
          const it = shrinkPath[Symbol.iterator]();
          const mrng = new Random(xorshift128plus(seed));
          let currentValue: Value<Iterable<Cmd>> | null = commandsArb.generate(mrng, biasFactor);

          // Run all commands of first Value
          simulateCommands(currentValue.value_);

          // Traverse the shrink tree in order to detect already seen ids
          const extractIdRegex = /^custom\((\d+)\)$/;
          while (currentValue !== null) {
            const currentItems = [...currentValue.value_].map((c) => +extractIdRegex.exec(c.toString())![1]);
            currentValue = getNthOrLast(
              commandsArb.shrink(currentValue.value_, currentValue.context).map((nextValue) => {
                // Run all commands of nextShrinkable
                simulateCommands(nextValue.value_);
                // Check nextShrinkable is strictly smaller than current one
                const nextItems = [...nextValue.value_].map((c) => +extractIdRegex.exec(c.toString())![1]);
                expect(isStrictlySmallerArray(nextItems, currentItems)).toBe(true);
                // Next is eligible for shrinking
                return nextValue;
              }),
              it.next().value!, // shrinkPath never ends: minLength is +infinity
            );
          }
        },
      ),
    );
  });

  it('should shrink the same way when based on replay data', async () => {
    await fc.assert(
      fc.property(
        fc.noShrink(fc.integer()),
        fc.nat(100),
        fc.option(fc.integer({ min: 2 }), { nil: undefined }),
        (seed, numValues, biasFactor) => {
          // create unused logOnCheck
          const logOnCheck: { data: string[] } = { data: [] };

          // generate scenario and simulate execution
          const rng = xorshift128plus(seed);
          const refArbitrary = commands([
            new FakeConstant(new SuccessCommand(logOnCheck)),
            new FakeConstant(new SkippedCommand(logOnCheck)),
            new FakeConstant(new FailureCommand(logOnCheck)),
            nat().map((v) => new SuccessIdCommand(v)),
          ]);
          const refValue: Value<Iterable<Cmd>> = refArbitrary.generate(new Random(rng), biasFactor);
          simulateCommands(refValue.value_);

          // trigger computation of replayPath
          // and extract shrinks for ref
          const refShrinks = [
            ...refArbitrary
              .shrink(refValue.value_, refValue.context)
              .take(numValues)
              .map((s) => [...s.value_].map((c) => c.toString())),
          ];

          // extract replayPath
          const replayPath = /\/\*replayPath=['"](.*)['"]\*\//.exec(refValue.value_.toString())![1];

          // generate scenario but do not simulate execution
          const noExecArbitrary = commands(
            [
              new FakeConstant(new SuccessCommand(logOnCheck)),
              new FakeConstant(new SkippedCommand(logOnCheck)),
              new FakeConstant(new FailureCommand(logOnCheck)),
              nat().map((v) => new SuccessIdCommand(v)),
            ],
            { replayPath },
          );
          const noExecValue: Value<Iterable<Cmd>> = noExecArbitrary.generate(new Random(rng), biasFactor);

          // check shrink values are identical
          const noExecShrinks = [
            ...noExecArbitrary
              .shrink(noExecValue.value_, noExecValue.context)
              .take(numValues)
              .map((s) => [...s.value_].map((c) => c.toString())),
          ];
          expect(noExecShrinks).toEqual(refShrinks);
        },
      ),
    );
  });
});

// Helpers

class FakeConstant extends Arbitrary<Cmd> {
  constructor(private readonly cmd: Cmd) {
    super();
  }
  generate(): Value<Cmd> {
    return new Value(this.cmd, undefined);
  }
  canShrinkWithoutContext(_value: unknown): _value is Cmd {
    return false;
  }
  shrink(): IteratorObject<Value<Cmd>> {
    return nil;
  }
}

class SuccessIdCommand implements Cmd {
  constructor(readonly id: number) {}
  check = () => true;
  run = () => {};
  toString = () => `custom(${this.id})`;
}

class SuccessCommand implements Cmd {
  constructor(readonly log: { data: string[] }) {}
  check = () => {
    this.log.data.push(this.toString());
    return true;
  };
  run = () => {};
  toString = () => 'success';
}

class SkippedCommand implements Cmd {
  constructor(readonly log: { data: string[] }) {}
  check = () => {
    this.log.data.push(this.toString());
    return false;
  };
  run = () => {};
  toString = () => 'skipped';
}

class FailureCommand implements Cmd {
  constructor(readonly log: { data: string[] }) {}
  check = () => {
    this.log.data.push(this.toString());
    return true;
  };
  run = () => {
    throw 'error';
  };
  toString = () => 'failure';
}
