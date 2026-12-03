import type { Arbitrary } from '../../../check/arbitrary/definition/Arbitrary.js';
import { getOrCreateAlphaNumericPercentArbitrary } from './CharacterRangeArbitraryBuilder.js';
import { stringFromUnit } from './StringFromUnitArbitraryBuilder.js';
import type { SizeForArbitrary } from '../helpers/MaxLengthFromMinLength.js';

export function buildUriQueryOrFragmentArbitrary(size: Exclude<SizeForArbitrary, 'max'>): Arbitrary<string> {
  // query         = *( pchar / "/" / "?" )
  // fragment      = *( pchar / "/" / "?" )
  return stringFromUnit(getOrCreateAlphaNumericPercentArbitrary("-._~!$&'()*+,;=:@/?"), { size });
}
