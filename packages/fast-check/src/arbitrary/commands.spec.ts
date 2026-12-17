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

  it('should shrink the same way when based on replay data even after several shrinks', async () => {
    await fc.assert(
      fc.property(
        fc.noShrink(fc.integer()),
        fc.array(fc.nat(20), { minLength: 1, maxLength: 10 }),
        fc.option(fc.integer({ min: 2 }), { nil: undefined }),
        (seed, path, biasFactor) => {
          // create unused logOnCheck
          const logOnCheck: { data: string[] } = { data: [] };
          const buildCommandsArb = (replayPath?: string) =>
            commands(
              [
                new FakeConstant(new SuccessCommand(logOnCheck)),
                new FakeConstant(new SkippedCommand(logOnCheck)),
                new FakeConstant(new FailureCommand(logOnCheck)),
                nat().map((v) => new SuccessIdCommand(v)),
              ],
              { replayPath },
            );

          // generate scenario and walk along a shrink path, simulating the execution of each value
          const rng = xorshift128plus(seed);
          const refArbitrary = buildCommandsArb();
          let refValue: Value<Iterable<Cmd>> = refArbitrary.generate(new Random(rng), biasFactor);
          simulateCommands(refValue.value_);
          const refShrinks: string[][][] = [];
          for (const index of path) {
            const shrinks = [...refArbitrary.shrink(refValue.value_, refValue.context).take(index + 1)];
            if (shrinks.length === 0) break;
            refShrinks.push(shrinks.map((s) => commandsToStrings(s.value_)));
            refValue = shrinks[shrinks.length - 1];
            simulateCommands(refValue.value_);
          }

          // extract replayPath
          const replayPath = /\/\*replayPath=['"](.*)['"]\*\//.exec(String(refValue.value_))![1];

          // walk along the same shrink path without simulating any execution
          const noExecArbitrary = buildCommandsArb(replayPath);
          let noExecValue: Value<Iterable<Cmd>> = noExecArbitrary.generate(new Random(rng), biasFactor);
          const noExecShrinks: string[][][] = [];
          for (const index of path.slice(0, refShrinks.length)) {
            const shrinks = [...noExecArbitrary.shrink(noExecValue.value_, noExecValue.context).take(index + 1)];
            noExecShrinks.push(shrinks.map((s) => commandsToStrings(s.value_)));
            noExecValue = shrinks[shrinks.length - 1];
          }
          expect(noExecShrinks).toEqual(refShrinks);
        },
      ),
    );
  });

  it('should resume shrinking with the removals at the index of the removal that produced the shrunk commands', async () => {
    await fc.assert(
      fc.property(
        fc.integer(),
        fc.option(fc.integer({ min: 2 }), { nil: undefined }),
        fc.nat(),
        fc.array(fc.boolean()),
        (seed, biasFactor, shrinkIndex, notExecutedMask) => {
          // Arrange
          const commandsArb = commands([nat().map((id) => new SuccessIdCommand(id))]);
          const baseCommands = commandsArb.generate(new Random(xorshift128plus(seed)), biasFactor);
          simulateCommands(baseCommands.value_);
          const baseItems = commandsToStrings(baseCommands.value_);
          // Distinct commands, so that the commands kept at the start of a shrunk value tell where the removal applied
          fc.pre(new Set(baseItems).size === baseItems.length);
          const removalsKeepingFirst = [...commandsArb.shrink(baseCommands.value_, baseCommands.context)].filter(
            (s) => {
              const items = commandsToStrings(s.value_);
              return items.length < baseItems.length && items[0] === baseItems[0];
            },
          );
          fc.pre(removalsKeepingFirst.length !== 0);
          const shrunkCommands = removalsKeepingFirst[shrinkIndex % removalsKeepingFirst.length];
          const removedAt = commonPrefixLength(commandsToStrings(shrunkCommands.value_), baseItems);
          // Some commands may not be executed, next shrinks only consider the executed ones
          const executedItems: string[] = [];
          let numExecutedBeforeRemovedAt = 0;
          [...shrunkCommands.value_].forEach((c, index) => {
            if (notExecutedMask[index]) return;
            c.run(model, real);
            executedItems.push(c.toString());
            if (index < removedAt) ++numExecutedBeforeRemovedAt;
          });
          fc.pre(numExecutedBeforeRemovedAt !== 0 && numExecutedBeforeRemovedAt < executedItems.length - 1);

          // Act
          const [firstShrink] = commandsArb.shrink(shrunkCommands.value_, shrunkCommands.context).take(1);

          // Assert
          // First shrink keeps the executed commands before removedAt and drops some of the following ones
          expect(firstShrink).toBeDefined();
          const firstItems = commandsToStrings(firstShrink.value_);
          const numKeptAtTheEnd = firstItems.length - numExecutedBeforeRemovedAt;
          expect(numKeptAtTheEnd).toBeGreaterThan(0);
          expect(firstItems.length).toBeLessThan(executedItems.length);
          expect(firstItems).toEqual([
            ...executedItems.slice(0, numExecutedBeforeRemovedAt),
            ...executedItems.slice(executedItems.length - numKeptAtTheEnd),
          ]);
        },
      ),
    );
  });

  it('should resume shrinking with the shrinks of the command whose shrink produced the shrunk commands', async () => {
    await fc.assert(
      fc.property(
        fc.integer(),
        fc.option(fc.integer({ min: 2 }), { nil: undefined }),
        fc.nat(),
        (seed, biasFactor, shrinkIndex) => {
          // Arrange
          const commandsArb = commands([nat().map((id) => new SuccessIdCommand(id))]);
          const baseCommands = commandsArb.generate(new Random(xorshift128plus(seed)), biasFactor);
          simulateCommands(baseCommands.value_);
          const baseItems = commandsToStrings(baseCommands.value_);
          fc.pre(baseItems.length >= 2); // with a single command, there is nothing to remove before shrinking it
          // Shrinks of one command keep all the commands, the shrunk one can be shrunk again if not custom(0)
          const shrinksOfOneCommand = [...commandsArb.shrink(baseCommands.value_, baseCommands.context)].filter((s) => {
            const items = commandsToStrings(s.value_);
            return items.length === baseItems.length && items[commonPrefixLength(items, baseItems)] !== 'custom(0)';
          });
          fc.pre(shrinksOfOneCommand.length !== 0);
          const shrunkCommands = shrinksOfOneCommand[shrinkIndex % shrinksOfOneCommand.length];
          const shrunkItems = commandsToStrings(shrunkCommands.value_);
          const shrunkAt = commonPrefixLength(shrunkItems, baseItems);
          simulateCommands(shrunkCommands.value_);

          // Act
          const [firstShrink] = commandsArb.shrink(shrunkCommands.value_, shrunkCommands.context).take(1);

          // Assert
          // First shrink only shrinks the command at shrunkAt further
          expect(firstShrink).toBeDefined();
          const firstItems = commandsToStrings(firstShrink.value_);
          expect(firstItems).toHaveLength(shrunkItems.length);
          expect(firstItems[shrunkAt]).not.toBe(shrunkItems[shrunkAt]);
          expect(firstItems.filter((_, index) => index !== shrunkAt)).toEqual(
            shrunkItems.filter((_, index) => index !== shrunkAt),
          );
        },
      ),
    );
  });

  it('should shrink into the same candidates as when not resuming, in another order', async () => {
    await fc.assert(
      fc.property(
        fc.integer(),
        fc.option(fc.integer({ min: 2 }), { nil: undefined }),
        fc.nat(),
        fc.array(fc.boolean()),
        (seed, biasFactor, shrinkIndex, notExecutedMask) => {
          // Arrange
          const commandsArb = commands([nat().map((id) => new SuccessIdCommand(id))]);
          const baseCommands = commandsArb.generate(new Random(xorshift128plus(seed)), biasFactor);
          simulateCommands(baseCommands.value_);
          const shrinks = [...commandsArb.shrink(baseCommands.value_, baseCommands.context)];
          fc.pre(shrinks.length !== 0);
          const shrunkCommands = shrinks[shrinkIndex % shrinks.length];
          [...shrunkCommands.value_].forEach((c, index) => {
            if (!notExecutedMask[index]) c.run(model, real);
          });
          const shrunkContext = shrunkCommands.context as { lastShrink: unknown };
          fc.pre(shrunkContext.lastShrink !== undefined); // the empty commands have nothing to resume from
          const notResumingContext = { ...shrunkContext, lastShrink: undefined };

          // Act
          const resumingShrinks = [...commandsArb.shrink(shrunkCommands.value_, shrunkContext)];
          const notResumingShrinks = [...commandsArb.shrink(shrunkCommands.value_, notResumingContext)];

          // Assert
          const toSortedItems = (shrinks: Value<Iterable<Cmd>>[]) =>
            shrinks.map((s) => commandsToStrings(s.value_).join(',')).sort();
          expect(toSortedItems(resumingShrinks)).toEqual(toSortedItems(notResumingShrinks));
        },
      ),
    );
  });
});

// Helpers

function commandsToStrings(cmds: Iterable<Cmd>): string[] {
  return [...cmds].map((c) => c.toString());
}

function commonPrefixLength(a: string[], b: string[]): number {
  let length = 0;
  while (length < a.length && length < b.length && a[length] === b[length]) {
    ++length;
  }
  return length;
}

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
