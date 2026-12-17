import type { ExecutionStatus } from './ExecutionStatus.js';

/**
 * Summary of the execution process
 * @since 1.9.0
 * @public
 */
export interface ExecutionTree<Ts> {
  /**
   * Status of the property
   * @since 1.9.0
   */
  status: ExecutionStatus;

  /**
   * Generated value
   * @since 1.9.0
   */
  value: Ts;

  /**
   * Values derived from this value
   * @since 1.9.0
   */
  children: ExecutionTree<Ts>[];
}
