import { assertUnmappable } from '../helpers/SharedUnmapperError.js';

export function paddedEightsToUuidMapper(t: [string, string, string, string]): string {
  return `${t[0]}-${t[1].substring(4)}-${t[1].substring(0, 4)}-${t[2].substring(0, 4)}-${t[2].substring(4)}${t[3]}`;
}

const UuidRegex = /^([0-9a-f]{8})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{12})$/;

export function paddedEightsToUuidUnmapper(value: unknown): [string, string, string, string] {
  assertUnmappable(typeof value === 'string');
  const m = UuidRegex.exec(value);
  assertUnmappable(m !== null);
  return [m[1], m[3] + m[2], m[4] + m[5].substring(0, 4), m[5].substring(4)];
}
