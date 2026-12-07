import { assertUnmappable } from '../helpers/SharedUnmapperError.js';

export function numberToPaddedEightMapper(n: number): string {
  return n.toString(16).padStart(8, '0');
}

export function numberToPaddedEightUnmapper(value: unknown): number {
  assertUnmappable(typeof value === 'string');
  assertUnmappable(value.length === 8);
  const n = parseInt(value, 16);
  assertUnmappable(value === numberToPaddedEightMapper(n));
  return n;
}
