/**
 * The error thrown by unmappers to reject the values they cannot unmap.
 * It is shared: unmappers are called many times on values they do not support and building errors is costly.
 */
export const unmappableError: Error = new Error('Unable to unmap the received value');

/**
 * Throw whenever the condition is not fulfilled, to be used by unmappers to reject the values they cannot unmap
 */
export function assertUnmappable(condition: unknown): asserts condition {
  if (!condition) {
    throw unmappableError;
  }
}
