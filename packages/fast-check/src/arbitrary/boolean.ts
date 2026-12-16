import type { Arbitrary } from '../check/arbitrary/definition/Arbitrary.js';
import { integer } from './integer.js';
import { noBias } from './noBias.js';
import { assertUnmappable } from './_internals/helpers/SharedUnmapperError.js';

function booleanMapper(v: number): boolean {
  return v === 1;
}

function booleanUnmapper(v: unknown): number {
  assertUnmappable(typeof v === 'boolean');
  return v === true ? 1 : 0;
}

/**
 * For boolean values - `true` or `false`
 * @remarks Since 0.0.6
 * @public
 */
function boolean(): Arbitrary<boolean> {
  return noBias(integer({ min: 0, max: 1 }).map(booleanMapper, booleanUnmapper));
}

export { boolean };
