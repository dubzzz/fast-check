import type { Arbitrary } from '../check/arbitrary/definition/Arbitrary.js';
import type { ArrayConstraintsInternal } from './array.js';
import { array } from './array.js';
import type { StringSharedConstraints } from './_shared/StringSharedConstraints.js';
import { textBiasData, textBiasDataForNonExactUnits } from './_internals/data/TextBiasData.js';
import { isExact } from './_internals/helpers/ExactArbitrary.js';
import { TextBias } from './_internals/implementations/TextBias.js';
import { stringUnit } from './_internals/StringUnitArbitrary.js';
import { patternsToStringMapper, patternsToStringUnmapperFor } from './_internals/mappers/PatternsToString.js';
export type { StringSharedConstraints } from './_shared/StringSharedConstraints.js';

/**
 * Constraints to be applied on arbitrary {@link string}
 * @since 3.22.0
 */
export type StringConstraints = StringSharedConstraints & {
  /**
   * A string results from the join between several unitary strings produced by the Arbitrary instance defined by `unit`.
   * The `minLength` and `maxLength` refers to the number of these units composing the string. In other words it does not have to be confound with `.length` on an instance of string.
   *
   * A unit can either be a fully custom Arbitrary or one of the pre-defined options:
   * - `'grapheme'` - Any printable grapheme as defined by the Unicode standard. This unit includes graphemes that may:
   *   - Span multiple code points (e.g., `'\u{0061}\u{0300}'`)
   *   - Consist of multiple characters (e.g., `'\u{1f431}'`)
   *   - Include non-European and non-ASCII characters.
   *   - **Note:** Graphemes produced by this unit are designed to remain visually distinct when joined together.
   *   - **Note:** We are relying on the specifications of Unicode 15.
   * - `'grapheme-composite'` - Any printable grapheme limited to a single code point. This option produces graphemes limited to a single code point.
   *   - **Note:** Graphemes produced by this unit are designed to remain visually distinct when joined together.
   *   - **Note:** We are relying on the specifications of Unicode 15.
   * - `'grapheme-ascii'` - Any printable ASCII character.
   * - `'binary'` - Any possible code point (except half surrogate pairs), regardless of how it may combine with subsequent code points in the produced string. This unit produces a single code point within the full Unicode range (0000-10FFFF).
   * - `'binary-ascii'` - Any possible ASCII character, including control characters. This unit produces any code point in the range 0000-00FF.
   *
   * @defaultValue 'grapheme-ascii'
   * @since 3.22.0
   */
  unit?: 'grapheme' | 'grapheme-composite' | 'grapheme-ascii' | 'binary' | 'binary-ascii' | Arbitrary<string>;
};

function extractUnitArbitrary(constraints: Readonly<Pick<StringConstraints, 'unit'>>): Arbitrary<string> {
  if (typeof constraints.unit === 'object') {
    return constraints.unit;
  }
  switch (constraints.unit) {
    case 'grapheme':
      return stringUnit('grapheme', 'full');
    case 'grapheme-composite':
      return stringUnit('composite', 'full');
    case 'grapheme-ascii':
    case undefined:
      return stringUnit('grapheme', 'ascii');
    case 'binary':
      return stringUnit('binary', 'full');
    case 'binary-ascii':
      return stringUnit('binary', 'ascii');
  }
}

/**
 * For strings of {@link char}
 *
 * @param constraints - Constraints to apply when building instances (since 2.4.0)
 *
 * @since 0.0.1
 */
export function string(constraints: Readonly<StringConstraints> = {}): Arbitrary<string> {
  const charArbitrary = extractUnitArbitrary(constraints);
  const unmapper = patternsToStringUnmapperFor(charArbitrary, constraints);
  // Special text is only injected into units known to produce whatever their canShrinkWithoutContext accepts
  const data = isExact(charArbitrary) ? textBiasData : textBiasDataForNonExactUnits;
  const experimentalCustomBias = new TextBias(charArbitrary, data);
  const enrichedConstraints: ArrayConstraintsInternal<string> = { ...constraints, experimentalCustomBias };
  return array(charArbitrary, enrichedConstraints).map(patternsToStringMapper, unmapper);
}
