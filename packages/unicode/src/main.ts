import { constant } from 'fast-check';
import type { Arbitrary } from 'fast-check';

/**
 * For single graphemes
 *
 * Every generated value is exactly one grapheme, so this arbitrary can be passed as `unit` to `string`.
 *
 * For the moment, it always produces `'a'`.
 *
 * @public
 */
export function unicode(): Arbitrary<string> {
  return constant('a');
}
