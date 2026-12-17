import { describe, expect, it, vi } from 'vitest';
import { nil } from '../../../utils/iterator.js';
import { Value } from '../../arbitrary/definition/Value.js';
import { PreconditionFailure } from '../../precondition/PreconditionFailure.js';
import type { Property } from '../../property/types/Property.js';
import type { PropertyFailure } from '../../property/types/PropertyFailure.js';
import { cloneMethod } from '../../symbols.js';
import { read } from '../configuration/QualifiedParameters.js';
import type { RunnerIterator } from '../RunnerIterator.js';
import { createRunnerIterator } from './RunnerIteratorBuilder.js';

describe('createRunnerIterator', () => {
  it.each([
    { path: '', numRuns: 0 },
    { path: '', numRuns: 3 },
    { path: '2', numRuns: 0 },
    { path: '2', numRuns: 3 },
  ])('should stop generating after $numRuns runs for path "$path"', ({ path, numRuns }) => {
    // Arrange
    const property = buildProperty();
    const iterator = createRunnerIterator(property, property, read({ path, numRuns }), 100);

    // Act
    for (let index = 0; index !== numRuns; ++index) {
      expect(iterator.next()).toEqual({ done: false, value: 42 });
      iterator.handleResult(null);
    }

    // Assert
    expect(iterator.next().done).toBe(true);
    expect(iterator.next().done).toBe(true);
    expect(property.generate).toHaveBeenCalledTimes(numRuns);
  });

  it('should replace skipped initial values before reaching numRuns', () => {
    // Arrange
    const property = buildProperty();
    const iterator = createRunnerIterator(property, property, read({ numRuns: 2 }), 100);

    // Act
    for (const result of [new PreconditionFailure(), null, new PreconditionFailure(), null]) {
      expect(iterator.next().done).toBe(false);
      iterator.handleResult(result);
    }

    // Assert
    expect(iterator.next().done).toBe(true);
    expect(property.generate).toHaveBeenCalledTimes(4);
    expect(iterator.runExecution.numSuccesses).toBe(2);
    expect(iterator.runExecution.numSkips).toBe(2);
  });

  it('should keep shrinking beyond numRuns after the last initial value fails', () => {
    // Arrange
    const property = buildProperty(function* () {
      yield new Value(2, undefined);
      yield new Value(1, undefined);
      yield new Value(0, undefined);
    });
    const iterator = createRunnerIterator(property, property, read({ numRuns: 2 }), 100);

    // Act
    expect(iterator.next().done).toBe(false);
    iterator.handleResult(null);
    expect(iterator.next().done).toBe(false);
    iterator.handleResult({ error: new Error('failure') });
    for (const value of [2, 1, 0]) {
      expect(iterator.next()).toEqual({ done: false, value });
      iterator.handleResult(null);
    }

    // Assert
    expect(iterator.next().done).toBe(true);
    expect(property.generate).toHaveBeenCalledTimes(2);
  });

  it('should consume all remaining shrinks when replaying a path containing a colon', () => {
    // Arrange
    const property = buildProperty(function* () {
      yield new Value(2, undefined);
      yield new Value(1, undefined);
      yield new Value(0, undefined);
    });
    const iterator = createRunnerIterator(property, property, read({ path: '2:0', numRuns: 1 }), 100);

    // Act
    for (const value of [2, 1, 0]) {
      expect(iterator.next()).toEqual({ done: false, value });
      iterator.handleResult(null);
    }

    // Assert
    expect(iterator.next().done).toBe(true);
    expect(property.generate).toHaveBeenCalledTimes(1);
  });

  it.each([
    { reason: 'interruption', result: new PreconditionFailure(true), maxSkips: 100 },
    { reason: 'too many skips', result: new PreconditionFailure(), maxSkips: 0 },
  ])('should not generate another value after $reason', ({ result, maxSkips }) => {
    // Arrange
    const property = buildProperty();
    const iterator = createRunnerIterator(property, property, read({ numRuns: 2 }), maxSkips);

    // Act
    expect(iterator.next().done).toBe(false);
    iterator.handleResult(result);

    // Assert
    expect(iterator.next().done).toBe(true);
    expect(property.generate).toHaveBeenCalledTimes(1);
  });

  describe('while shrinking', () => {
    const failure: PropertyFailure = { error: new Error('failure') };

    it('should not execute again a candidate already known to pass, but keep counting it in the path', () => {
      // Arrange
      const property = buildProperty(shrinkInto({ 42: [1, 2, 1, 3] }));
      const iterator = createRunnerIterator(property, property, read({ numRuns: 1 }), 100);

      // Act
      const executed = runIterator(iterator, (value) => (value === 42 || value === 3 ? failure : null));

      // Assert
      expect(executed).toEqual([42, 1, 2, 3]);
      expect(counterexamplePathOf(iterator)).toBe('0:3');
    });

    it('should not execute again a candidate already rejected by a precondition', () => {
      // Arrange
      const property = buildProperty(shrinkInto({ 42: [1, 2, 1, 3] }));
      const iterator = createRunnerIterator(property, property, read({ numRuns: 1 }), 100);

      // Act
      const executed = runIterator(iterator, (value) =>
        value === 42 || value === 3 ? failure : value === 1 ? new PreconditionFailure() : null,
      );

      // Assert
      expect(executed).toEqual([42, 1, 2, 3]);
      expect(counterexamplePathOf(iterator)).toBe('0:3');
    });

    it('should execute again a candidate already known to fail', () => {
      // Arrange
      const property = buildProperty(shrinkInto({ 42: [7], 7: [7, 0] }));
      const iterator = createRunnerIterator(property, property, read({ numRuns: 1 }), 100);
      let numFailuresOf7 = 0;

      // Act
      const executed = runIterator(iterator, (value) =>
        value === 42 || (value === 7 && ++numFailuresOf7 === 1) ? failure : null,
      );

      // Assert
      expect(executed).toEqual([42, 7, 7, 0]);
      expect(counterexamplePathOf(iterator)).toBe('0:0');
    });

    it('should execute every candidate when noShrinkCache is set', () => {
      // Arrange
      const property = buildProperty(shrinkInto({ 42: [1, 2, 1, 3] }));
      const iterator = createRunnerIterator(property, property, read({ numRuns: 1, noShrinkCache: true }), 100);

      // Act
      const executed = runIterator(iterator, (value) => (value === 42 || value === 3 ? failure : null));

      // Assert
      expect(executed).toEqual([42, 1, 2, 1, 3]);
      expect(counterexamplePathOf(iterator)).toBe('0:3');
    });

    it('should execute a candidate known to pass after 1000 known ones in a row', () => {
      // Arrange
      const property = buildProperty((value) =>
        value.value === 42 ? Iterator.from({ next: () => ({ done: false, value: new Value(0, undefined) }) }) : nil,
      );
      const iterator = createRunnerIterator(property, property, read({ numRuns: 1 }), 100);
      let numExecutionsOf0 = 0;

      // Act
      const executed = runIterator(iterator, (value) =>
        value === 42 || (value === 0 && ++numExecutionsOf0 === 2) ? failure : null,
      );

      // Assert
      expect(executed).toEqual([42, 0, 0]);
      expect(counterexamplePathOf(iterator)).toBe('0:1001'); // 1000 candidates skipped between the two executions
    });

    it('should execute again candidates that cannot be compared by structure', () => {
      // Arrange
      const fn = () => {};
      const property = buildProperty<unknown>(shrinkInto({ 42: [fn, 1, fn] }));
      const iterator = createRunnerIterator(property, property, read({ numRuns: 1 }), 100);

      // Act
      const executed = runIterator(iterator, (value) => (value === 42 ? failure : null));

      // Assert
      expect(executed).toEqual([42, fn, 1, fn]);
    });

    it('should execute again cloneable candidates', () => {
      // Arrange
      const buildCloneable = (): unknown[] => Object.defineProperty([1], cloneMethod, { value: buildCloneable });
      const property = buildProperty<unknown>(shrinkInto({ 42: [buildCloneable(), buildCloneable()] }));
      const iterator = createRunnerIterator(property, property, read({ numRuns: 1 }), 100);

      // Act
      const executed = runIterator(iterator, (value) => (value === 42 ? failure : null));

      // Assert
      expect(executed).toEqual([42, [1], [1]]);
    });

    it('should compare candidates as they were before their execution', () => {
      // Arrange
      const property = buildProperty<unknown>(shrinkInto({ 42: [[1], [2], [1]] }));
      const iterator = createRunnerIterator(property, property, read({ numRuns: 1 }), 100);
      const seen: unknown[] = [];

      // Act
      runIterator(iterator, (value) => {
        if (value === 42) {
          return failure;
        }
        const array = value as number[];
        seen.push([...array]);
        array[0] = 2; // the predicate alters its input
        return null;
      });

      // Assert
      expect(seen).toEqual([[1], [2]]); // [1] passed before being altered into [2]: [2] is not known yet but [1] is
    });
  });
});

// Helpers

function buildProperty<T = number>(shrink: Property<T>['shrink'] = () => nil) {
  return {
    generate: vi.fn(() => new Value(42 as T, undefined)),
    shrink,
    run: () => null,
  } satisfies Property<T>;
}

function shrinkInto<T>(candidatesFor: Record<number, T[]>): Property<T>['shrink'] {
  return (value) =>
    typeof value.value === 'number' && value.value in candidatesFor
      ? Iterator.from(candidatesFor[value.value].map((candidate) => new Value(candidate, undefined)))
      : nil;
}

/** Drive the iterator the way the runner does, and list the executed values */
function runIterator<T>(
  iterator: RunnerIterator<T>,
  predicate: (value: T) => PreconditionFailure | PropertyFailure | null,
): T[] {
  const executed: T[] = [];
  for (let next = iterator.next(); !next.done; next = iterator.next()) {
    executed.push(next.value);
    iterator.handleResult(predicate(next.value));
  }
  return executed;
}

function counterexamplePathOf<T>(iterator: RunnerIterator<T>): string | null {
  return iterator.runExecution.toRunDetails(0, '', read({})).counterexamplePath;
}
