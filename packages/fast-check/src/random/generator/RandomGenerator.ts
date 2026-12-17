import type { RandomGenerator as PureRandRandomGenerator } from 'pure-rand/types/RandomGenerator';
import type { JumpableRandomGenerator } from 'pure-rand/types/JumpableRandomGenerator';
import { skipN } from 'pure-rand/utils/skipN';

/**
 * Random generator coming from pure-rand v8, jumpable or not.
 * @remarks Since 4.6.0
 * @public
 */
export type RandomGenerator = PureRandRandomGenerator | JumpableRandomGenerator;

export type RandomGeneratorInternal = JumpableRandomGenerator;

export function adaptRandomGenerator(rng: RandomGenerator): RandomGeneratorInternal {
  if ('jump' in rng && typeof rng.jump === 'function') {
    return rng;
  }
  return {
    clone: () => adaptRandomGenerator(rng.clone()),
    next: () => rng.next(),
    jump: () => skipN(rng, 42),
    getState: () => rng.getState(),
  };
}
