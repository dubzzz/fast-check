import { Arbitrary } from '../../check/arbitrary/definition/Arbitrary.js';
import { Value } from '../../check/arbitrary/definition/Value.js';
import { xorshift128plus } from 'pure-rand/generator/xorshift128plus';
import { Random } from '../../random/generator/Random.js';
import { nil } from '../../utils/iterator.js';
import type { Scheduler } from './interfaces/Scheduler.js';
import type { ScheduledTask, TaskSelector } from './implementations/SchedulerImplem.js';
import { SchedulerImplem } from './implementations/SchedulerImplem.js';

/**
 * Passed instance of mrng should never be altered from the outside.
 * Passed instance will never be affected by current code but always cloned before usage.
 */
function buildNextTaskIndex<TMetaData>(mrng: Random): TaskSelector<TMetaData> {
  const clonedMrng = mrng.clone();
  return {
    clone: (): TaskSelector<TMetaData> => buildNextTaskIndex(mrng),
    nextTaskIndex: (scheduledTasks: ScheduledTask<TMetaData>[]): number => {
      return clonedMrng.nextInt(0, scheduledTasks.length - 1);
    },
  };
}

export class SchedulerArbitrary<TMetaData> extends Arbitrary<Scheduler<TMetaData>> {
  constructor(readonly act: (f: () => Promise<void>) => Promise<unknown>) {
    super();
  }

  generate(mrng: Random, _biasFactor: number | undefined): Value<Scheduler<TMetaData>> {
    // The scheduler draws the order of its tasks out of its own generator, seeded by one draw of mrng.
    // Consuming that draw keeps the values generated after the scheduler (next arguments of the property...)
    // independent from the order of the tasks: drawing directly out of a clone of mrng made them replay the
    // very same random sequence. It stays a pure function of mrng, so runs replay identically.
    const seed = mrng.nextInt(-0x80000000, 0x7fffffff);
    const schedulerMrng = new Random(xorshift128plus(seed));
    return new Value(new SchedulerImplem<TMetaData>(this.act, buildNextTaskIndex(schedulerMrng)), undefined);
  }

  canShrinkWithoutContext(_value: unknown): _value is Scheduler<TMetaData> {
    // Not supported yet
    return false;
  }

  shrink(_value: Scheduler<TMetaData>, _context?: unknown): IteratorObject<Value<Scheduler<TMetaData>>> {
    // Not supported yet
    return nil;
  }
}
