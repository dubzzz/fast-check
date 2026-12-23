import type { Arbitrary } from 'fast-check';
import { buildGraphemeArbitrary } from './internals/GraphemeArbitrary.js';
import { getUnicodeTables } from './internals/UnicodeTables.js';

let cachedUnicode: Arbitrary<string> | undefined;

/**
 * For single graphemes
 *
 * Every generated value is exactly one grapheme, so this arbitrary can be passed as `unit` to `string`.
 * It covers any grapheme of Unicode: simple code points, code points with any number of combining marks,
 * emojis including their variations and sequences, flags, Korean syllables, conjuncts of Indic scripts, controls...
 *
 * The graphemes it produces stay unchanged whatever the graphemes around them. As a consequence, it does not produce the
 * graphemes that would merge with their neighbours when concatenated such as a combining mark alone or half a flag.
 *
 * It relies on the rules and code points shared by Unicode 15.1, 16.0 and 17.0.
 *
 * @public
 */
export function unicode(): Arbitrary<string> {
  return (cachedUnicode ??= buildGraphemeArbitrary(getUnicodeTables()));
}
