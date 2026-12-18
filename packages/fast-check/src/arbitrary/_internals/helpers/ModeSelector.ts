import type { Random } from '../../../random/generator/Random.js';

/**
 * Uniform number in [0, 1) dedicated to the categorical "mode" decision of an arbitrary:
 * biased or not, which kind of special value...
 * At most one call per call to generate (per arbitrary instance).
 */
export function nextModeSelector(mrng: Random): number {
  return mrng.nextInt(0, 0x3fffffff) / 0x40000000;
}
