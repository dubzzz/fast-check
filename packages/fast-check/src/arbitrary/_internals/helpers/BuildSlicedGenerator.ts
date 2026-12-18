import type { Arbitrary } from '../../../check/arbitrary/definition/Arbitrary.js';
import type { Random } from '../../../random/generator/Random.js';
import { NoopSlicedGenerator } from '../implementations/NoopSlicedGenerator.js';
import { SlicedBasedGenerator } from '../implementations/SlicedBasedGenerator.js';
import type { SlicedGenerator } from '../interfaces/SlicedGenerator.js';

/**
 * Build a {@link SlicedGenerator}
 *
 * @param arb - Arbitrary able to generate values
 * @param mrng - Random number generator
 * @param slices - Slices to be used (WARNING: while we accept no slices, slices themselves must never empty)
 * @param biasFactor - The current bias factor
 * @param slicesSelected - Whether or not the caller selected the slices fallbacks, it is expected to select them on 1 run over biasFactor
 */
export function buildSlicedGenerator<T>(
  arb: Arbitrary<T>,
  mrng: Random,
  slices: T[][],
  biasFactor: number | undefined,
  slicesSelected: boolean,
): SlicedGenerator<T> {
  // We by-pass any slice-based logic if one of:
  // - no bias
  // - no slices
  // - not our turn: we only apply the slices fallbacks on 1 run over biasFactor
  if (biasFactor === undefined || slices.length === 0 || !slicesSelected) {
    return new NoopSlicedGenerator(arb, mrng, biasFactor);
  }
  return new SlicedBasedGenerator(arb, mrng, slices, biasFactor);
}
