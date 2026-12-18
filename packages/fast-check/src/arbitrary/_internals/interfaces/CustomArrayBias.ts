import type { Value } from '../../../check/arbitrary/definition/Value.js';
import type { Random } from '../../../random/generator/Random.js';

/**
 * Internal hook letting the caller of an array take over its biased branch
 * (used by string to produce special text content: atoms, tokens, shapes)
 */
export type CustomArrayBias<T> = {
  /**
   * Build the items of a biased array
   *
   * @param mrng - Random number generator
   * @param selector - Uniform number in [0, 1) giving the position of the run inside the biased branch (mode and sub-choices)
   * @param biasFactor - The current bias factor
   * @param minLength - Minimal number of items
   * @param maxGeneratedLength - Maximal number of items (never exceeded)
   */
  generateItems: (
    mrng: Random,
    selector: number,
    biasFactor: number,
    minLength: number,
    maxGeneratedLength: number,
  ) => Value<T>[];
};
