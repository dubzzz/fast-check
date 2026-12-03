import type { Arbitrary } from '../../../check/arbitrary/definition/Arbitrary.js';
import type { ArrayConstraintsInternal } from '../../array.js';
import { array } from '../../array.js';
import type { StringSharedConstraints } from '../../_shared/StringSharedConstraints.js';
import { createSlicesForString } from '../helpers/SlicesForStringBuilder.js';
import { patternsToStringMapper, patternsToStringUnmapperFor } from '../mappers/PatternsToString.js';

/**
 * Build a string arbitrary out of an already resolved unit arbitrary.
 *
 * Contrary to `string`, it does not need to resolve the unit from the received constraints.
 * As such it does not depend on the large tables of Unicode ranges required by some of the built-in units.
 * It should be preferred over `string` whenever the unit is a custom arbitrary.
 */
export function stringFromUnit(
  charArbitrary: Arbitrary<string>,
  constraints: Readonly<StringSharedConstraints>,
): Arbitrary<string> {
  const unmapper = patternsToStringUnmapperFor(charArbitrary, constraints);
  const experimentalCustomSlices = createSlicesForString(charArbitrary, constraints);
  const enrichedConstraints: ArrayConstraintsInternal<string> = { ...constraints, experimentalCustomSlices };
  return array(charArbitrary, enrichedConstraints).map(patternsToStringMapper, unmapper);
}
