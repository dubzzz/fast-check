import type { Value } from '../arbitrary/definition/Value.js';
import { PreconditionFailure } from '../precondition/PreconditionFailure.js';
import type { PropertyFailure } from '../property/types/PropertyFailure.js';
import type { VerbosityLevel } from './configuration/VerbosityLevel.js';
import { RunExecution } from './reporter/RunExecution.js';
import type { ShrinkCache } from './utils/ShrinkCache.js';
import { structuralKey } from './utils/StructuralKey.js';

/**
 * Maximal number of shrink candidates skipped in a row because they are known not to fail.
 * The next one gets executed anyway: shrinkers yielding the same value forever must not block the runner.
 */
const MaxConsecutiveKnownCandidates = 1000;

/**
 * Responsible for the iteration logic
 *
 * Workflow:
 * 1- Call to `next` gives back the value to test
 * 2- Call to `handleResult` takes into account the execution status
 * 3- Back to 1
 */
export class RunnerIterator<Ts> implements IterableIterator<Ts> {
  runExecution: RunExecution<Ts>;
  private currentIdx: number;
  private currentValue: Value<Ts> | undefined;
  private currentKey: number | undefined;
  private nextValues: IterableIterator<Value<Ts>>;
  constructor(
    readonly sourceValues: IteratorObject<Value<Ts>, unknown, unknown>,
    readonly shrink: (value: Value<Ts>) => IterableIterator<Value<Ts>>,
    verbose: VerbosityLevel,
    readonly maxSkips: number,
    readonly maxInitialIterations: number,
    readonly shrinkCache: ShrinkCache | undefined,
  ) {
    this.runExecution = new RunExecution<Ts>(verbose, maxSkips);
    this.currentIdx = -1;
    this.nextValues = sourceValues;
  }
  [Symbol.iterator](): IterableIterator<Ts> {
    return this;
  }
  next(): IteratorResult<Ts> {
    if (
      this.runExecution.interrupted ||
      (this.nextValues === this.sourceValues && this.runExecution.numSuccesses >= this.maxInitialIterations)
    ) {
      return { done: true, value: undefined };
    }
    const nextValue = this.nextCandidate();
    if (nextValue.done) {
      return { done: true, value: undefined };
    }
    this.currentValue = nextValue.value;
    ++this.currentIdx;
    return { done: false, value: nextValue.value.value_ };
  }
  private nextCandidate(): IteratorResult<Value<Ts>> {
    this.currentKey = undefined;
    if (this.shrinkCache === undefined || this.nextValues === this.sourceValues) {
      // Values preceding the first failure are always executed
      return this.nextValues.next();
    }
    // While shrinking, the same value often comes back through distinct shrink paths: we do not execute it again
    // when it is already known not to fail. Skipped candidates keep their index so that paths can still be replayed.
    for (let numKnown = 0; ; ++numKnown) {
      const candidate = this.nextValues.next();
      if (candidate.done) {
        return candidate;
      }
      // The key has to be computed before the execution as the predicate may alter the value
      const key = candidate.value.hasToBeCloned ? undefined : structuralKey(candidate.value.value_);
      if (key === undefined || numKnown === MaxConsecutiveKnownCandidates || !this.shrinkCache.has(key)) {
        this.currentKey = key;
        return candidate;
      }
      ++this.currentIdx;
    }
  }
  handleResult(result: PreconditionFailure | PropertyFailure | null): void {
    // WARNING: This function has to be called after a call to next
    //          Otherwise it will not be able to execute with the right currentShrinkable (or crash)
    // As a consequence: currentShrinkable is always defined in the code below
    if (result !== null && typeof result === 'object' && !PreconditionFailure.isFailure(result)) {
      // failed run
      // oxlint-disable-next-line typescript/no-non-null-assertion
      this.runExecution.fail(this.currentValue!.value_, this.currentIdx, result);
      this.currentIdx = -1;
      // oxlint-disable-next-line typescript/no-non-null-assertion
      this.nextValues = this.shrink(this.currentValue!);
    } else if (result !== null) {
      if (!result.interruptExecution) {
        // skipped run
        // oxlint-disable-next-line typescript/no-non-null-assertion
        this.runExecution.skip(this.currentValue!.value_);
        this.rememberCurrentAsNotFailing();
      } else {
        // interrupt signal
        this.runExecution.interrupt();
      }
    } else {
      // successful run
      // oxlint-disable-next-line typescript/no-non-null-assertion
      this.runExecution.success(this.currentValue!.value_);
      this.rememberCurrentAsNotFailing();
    }
  }
  private rememberCurrentAsNotFailing(): void {
    if (this.currentKey !== undefined) {
      this.shrinkCache?.add(this.currentKey);
    }
  }
}
