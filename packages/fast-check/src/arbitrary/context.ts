import { cloneMethod } from '../check/symbols.js';
import type { Arbitrary } from '../check/arbitrary/definition/Arbitrary.js';
import { constant } from './constant.js';

/**
 * Execution context attached to one predicate run
 * @since 2.2.0
 * @public
 */
export interface ContextValue {
  /**
   * Log execution details during a test.
   * Very helpful when troubleshooting failures
   * @param data - Data to be logged into the current context
   * @since 1.8.0
   */
  log(data: string): void;
  /**
   * Number of logs already logged into current context
   * @since 1.8.0
   */
  size(): number;
}

class ContextImplem implements ContextValue {
  private readonly receivedLogs: string[];
  constructor() {
    this.receivedLogs = [];
  }
  log(data: string): void {
    this.receivedLogs.push(data);
  }
  size(): number {
    return this.receivedLogs.length;
  }
  toString() {
    return JSON.stringify({ logs: this.receivedLogs });
  }
  [cloneMethod]() {
    return new ContextImplem();
  }
}

/**
 * Produce a {@link ContextValue} instance
 * @since 1.8.0
 * @public
 */
export function context(): Arbitrary<ContextValue> {
  return constant(new ContextImplem());
}
