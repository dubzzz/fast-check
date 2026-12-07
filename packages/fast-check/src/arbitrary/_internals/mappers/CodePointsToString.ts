import { assertUnmappable } from '../helpers/SharedUnmapperError.js';

/** tab is supposed to be composed of valid code-points, not halved surrogate pairs */
export function codePointsToStringMapper(tab: string[]): string {
  return tab.join('');
}

export function codePointsToStringUnmapper(value: unknown): string[] {
  assertUnmappable(typeof value === 'string');
  return [...value];
}
