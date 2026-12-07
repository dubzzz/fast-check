import { sharedUnmapperError } from '../helpers/SharedUnmapperError.js';

export function charsToStringMapper(tab: string[]): string {
  return tab.join('');
}

export function charsToStringUnmapper(value: unknown): string[] {
  if (typeof value !== 'string') {
    throw sharedUnmapperError;
  }
  return value.split('');
}
