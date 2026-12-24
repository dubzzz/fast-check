import { uniformBigInt } from 'pure-rand/distribution/uniformBigInt';
import { uniformInt } from 'pure-rand/distribution/uniformInt';
import { xorshift128plusFromState } from 'pure-rand/generator/xorshift128plus';
import type { JumpableRandomGenerator } from 'pure-rand/types/JumpableRandomGenerator';

/**
 * Wrapper around an instance of a `pure-rand`'s random number generator
 * offering a simpler interface to deal with random with impure patterns
 *
 * @since 1.0.0
 */
export class Random {
  /** @internal */
  private internalRng: JumpableRandomGenerator;

  /**
   * Create a mutable random number generator by cloning the passed one and mutate it
   * @param sourceRng - Immutable random generator from pure-rand library, will not be altered (a clone will be)
   */
  constructor(sourceRng: JumpableRandomGenerator) {
    this.internalRng = sourceRng.clone();
  }

  /**
   * Clone the random number generator
   */
  clone(): Random {
    return new Random(this.internalRng);
  }

  /**
   * Hand over the current sequence to a new instance, and move the current instance to an unrelated one
   *
   * To be used instead of {@link clone} when generating a value holding its own random number generator.
   * With a clone, the values generated next to it would come from the very same random numbers.
   *
   * @internal
   */
  split(): Random {
    const other = this.clone();
    const rng = this.internalRng;
    // Without the jump, the new sequence would be derived from the first values of the sequence being handed over.
    // With only the jump, the new sequence would be the one used by the next run of the property.
    rng.jump();
    this.internalRng = xorshift128plusFromState([rng.next(), rng.next(), rng.next(), rng.next()]);
    return other;
  }

  /**
   * Generate a random integer between min (included) and max (included)
   * @param min - Minimal integer value
   * @param max - Maximal integer value
   */
  nextInt(min: number, max: number): number {
    return uniformInt(this.internalRng, min, max);
  }

  /**
   * Generate a random bigint between min (included) and max (included)
   * @param min - Minimal bigint value
   * @param max - Maximal bigint value
   */
  nextBigInt(min: bigint, max: bigint): bigint {
    return uniformBigInt(this.internalRng, min, max);
  }

  /**
   * Extract the internal state of the internal RandomGenerator backing the current instance of Random
   */
  getState(): readonly number[] | undefined {
    if ('getState' in this.internalRng && typeof this.internalRng.getState === 'function') {
      return this.internalRng.getState();
    }
    return undefined;
  }
}
