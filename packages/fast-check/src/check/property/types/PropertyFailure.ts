/**
 * Represent failures of the property
 * @since 3.0.0
 * @public
 */
export type PropertyFailure = {
  /**
   * The original error that has been intercepted.
   * Possibly not an instance Error as users can throw anything.
   * @since 3.0.0
   */
  error: unknown;
};
