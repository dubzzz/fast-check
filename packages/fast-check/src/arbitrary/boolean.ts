import type { Arbitrary } from '../check/arbitrary/definition/Arbitrary.js';
import { integer } from './integer.js';
import { noBias } from './noBias.js';
import { sharedUnmapperError } from './_internals/helpers/SharedUnmapperError.js';

function booleanMapper(v: number): boolean {
  return v === 1;
}

function booleanUnmapper(v: unknown): number {
  if (typeof v !== 'boolean') throw sharedUnmapperError;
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
