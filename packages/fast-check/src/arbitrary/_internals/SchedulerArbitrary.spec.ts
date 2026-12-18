import { beforeEach, describe, it, expect, vi } from 'vitest';
import { SchedulerArbitrary } from './SchedulerArbitrary.js';
import { xorshift128plus } from 'pure-rand/generator/xorshift128plus';
import { Random } from '../../random/generator/Random.js';
import { fakeRandom } from '../__test-helpers__/RandomHelpers.js';

import * as SchedulerImplemMock from './implementations/SchedulerImplem.js';
import type { ScheduledTask } from './implementations/SchedulerImplem.js';

function beforeEachHook() {
  vi.resetModules();
  vi.restoreAllMocks();
}
beforeEach(beforeEachHook);

describe('SchedulerArbitrary', () => {
  describe('generate', () => {
    it('should instanciate a SchedulerImplem seeded by a single draw of the received random generator', () => {
      // Arrange
      const act = vi.fn();
      const { instance: mrng, clone, nextInt } = fakeRandom();
      nextInt.mockReturnValueOnce(42);
      const fakeScheduler = {} as SchedulerImplemMock.SchedulerImplem<unknown>;
      const SchedulerImplem = vi.spyOn(SchedulerImplemMock, 'SchedulerImplem');
      SchedulerImplem.mockImplementation(function () {
        return fakeScheduler;
      });

      // Act
      const arb = new SchedulerArbitrary(act);
      const g = arb.generate(mrng, undefined);

      // Assert
      expect(g.value).toBe(fakeScheduler);
      expect(SchedulerImplem).toHaveBeenCalledTimes(1);
      expect(SchedulerImplem).toHaveBeenCalledWith(
        act,
        expect.objectContaining({ clone: expect.any(Function), nextTaskIndex: expect.any(Function) }),
      );
      expect(nextInt).toHaveBeenCalledTimes(1);
      expect(nextInt).toHaveBeenCalledWith(-0x80000000, 0x7fffffff);
      expect(clone).not.toHaveBeenCalled();
    });

    it('should build the same taskScheduler for the same draw of the received random generator', () => {
      // Arrange
      const act = vi.fn();
      const scheduledTasks = [{}, {}, {}, {}, {}, {}, {}, {}] as ScheduledTask<unknown>[];
      const { instance: mrngA, nextInt: nextIntA } = fakeRandom();
      const { instance: mrngB, nextInt: nextIntB } = fakeRandom();
      nextIntA.mockReturnValueOnce(42);
      nextIntB.mockReturnValueOnce(42);
      const SchedulerImplem = vi.spyOn(SchedulerImplemMock, 'SchedulerImplem');
      SchedulerImplem.mockImplementation(function () {
        return {} as SchedulerImplemMock.SchedulerImplem<unknown>;
      });
      const arb = new SchedulerArbitrary(act);
      arb.generate(mrngA, undefined);
      arb.generate(mrngB, undefined);

      // Act
      const taskSchedulerA = SchedulerImplem.mock.calls[0][1];
      const taskSchedulerB = SchedulerImplem.mock.calls[1][1];
      const indexesA = [...Array(10)].map(() => taskSchedulerA.nextTaskIndex(scheduledTasks));
      const indexesB = [...Array(10)].map(() => taskSchedulerB.nextTaskIndex(scheduledTasks));

      // Assert
      expect(indexesA).toEqual(indexesB);
      for (const index of indexesA) {
        expect(index).toBeGreaterThanOrEqual(0);
        expect(index).toBeLessThan(scheduledTasks.length);
      }
    });

    it('should build a taskScheduler that can be cloned and create the same values', () => {
      // Arrange
      const act = vi.fn();
      const scheduledTasks = [{}, {}, {}, {}, {}, {}, {}, {}] as ScheduledTask<unknown>[];
      const mrng = new Random(xorshift128plus(1));
      const SchedulerImplem = vi.spyOn(SchedulerImplemMock, 'SchedulerImplem');
      SchedulerImplem.mockImplementation(function () {
        return {} as SchedulerImplemMock.SchedulerImplem<unknown>;
      });
      const arb = new SchedulerArbitrary(act);
      arb.generate(mrng, undefined);

      // Act
      const taskScheduler = SchedulerImplem.mock.calls[0][1];
      const v1 = taskScheduler.nextTaskIndex(scheduledTasks);
      const v2 = taskScheduler.nextTaskIndex(scheduledTasks);
      const taskScheduler2 = taskScheduler.clone();
      const u1 = taskScheduler2.nextTaskIndex(scheduledTasks);
      const u2 = taskScheduler2.nextTaskIndex(scheduledTasks);

      // Assert
      expect(u1).toBe(v1);
      expect(u2).toBe(v2);
    });

    it('should not draw the order of tasks out of the values generated after the scheduler', () => {
      // Arrange
      const act = vi.fn();
      const scheduledTasks = [{}, {}, {}, {}, {}, {}, {}, {}, {}, {}] as ScheduledTask<unknown>[];
      const SchedulerImplem = vi.spyOn(SchedulerImplemMock, 'SchedulerImplem');
      SchedulerImplem.mockImplementation(function () {
        return {} as SchedulerImplemMock.SchedulerImplem<unknown>;
      });
      const arb = new SchedulerArbitrary(act);

      for (let seed = 0; seed !== 10; ++seed) {
        // Act
        const mrng = new Random(xorshift128plus(seed));
        arb.generate(mrng, undefined);
        const taskScheduler = SchedulerImplem.mock.calls[seed][1];
        const orderOfTasks = [...Array(20)].map(() => taskScheduler.nextTaskIndex(scheduledTasks));
        const nextValues = [...Array(20)].map(() => mrng.nextInt(0, scheduledTasks.length - 1));

        // Assert
        expect(orderOfTasks).not.toEqual(nextValues);
      }
    });
  });

  describe('canShrinkWithoutContext', () => {
    it('should return false for any Scheduler received without any context (even for SchedulerImplem)', () => {
      // Arrange
      const act = vi.fn();

      // Act
      const arb = new SchedulerArbitrary(act);
      const out = arb.canShrinkWithoutContext(
        new SchedulerImplemMock.SchedulerImplem(act, { clone: vi.fn(), nextTaskIndex: vi.fn() }),
      );

      // Assert
      expect(out).toBe(false);
    });

    it('should return false even for its own values', () => {
      // Arrange
      const act = vi.fn();
      const { instance: mrng } = fakeRandom();

      // Act
      const arb = new SchedulerArbitrary(act);
      const g = arb.generate(mrng, undefined);
      const out = arb.canShrinkWithoutContext(g.value);

      // Assert
      expect(out).toBe(false);
    });
  });

  describe('shrink', () => {
    it('should always shrink to nil', () => {
      // Arrange
      const act = vi.fn();
      const { instance: mrng } = fakeRandom();

      // Act
      const arb = new SchedulerArbitrary(act);
      const { value, context } = arb.generate(mrng, undefined);
      const shrinks = [...arb.shrink(value, context)];

      // Assert
      expect(shrinks).toHaveLength(0);
    });
  });
});
