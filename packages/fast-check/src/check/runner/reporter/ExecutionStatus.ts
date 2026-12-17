/**
 * Status of the execution of the property
 * @since 1.11.0 (previously a TypeScript-only `const enum` in 1.9.0)
 */
export enum ExecutionStatus {
  Success = 0,
  Skipped = -1,
  Failure = 1,
}
