import { assertUnmappable } from '../helpers/SharedUnmapperError.js';

export function arrayToMapMapper<TKey, TValue>(data: [TKey, TValue][]): Map<TKey, TValue> {
  return new Map(data);
}

export function arrayToMapUnmapper<TKey, TValue>(value: unknown): [TKey, TValue][] {
  assertUnmappable(typeof value === 'object' && value !== null);
  assertUnmappable('constructor' in value && value.constructor === Map);
  // Remark: We do not really check for TValue, this will be the responsability of our caller
  // Unmappers are not supposed to inspect to far into the data they receive, they just have to check if the value
  // could have been produced using them: here Array -> Map so if it is a Map then we just return the array.
  return Array.from(value as Map<TKey, TValue>);
}
