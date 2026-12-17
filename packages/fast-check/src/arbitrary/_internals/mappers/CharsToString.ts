import { assertUnmappable } from '../helpers/SharedUnmapperError.js';

export function charsToStringMapper(tab: string[]): string {
  return tab.join('');
}

export function charsToStringUnmapper(value: unknown): string[] {
  assertUnmappable(typeof value === 'string');
  return value.split('');
}
