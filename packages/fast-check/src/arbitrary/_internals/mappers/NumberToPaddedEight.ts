import { sharedUnmapperError } from '../helpers/SharedUnmapperError.js';

export function numberToPaddedEightMapper(n: number): string {
  return n.toString(16).padStart(8, '0');
}

export function numberToPaddedEightUnmapper(value: unknown): number {
  if (typeof value !== 'string') {
    throw sharedUnmapperError;
  }
  if (value.length !== 8) {
    throw sharedUnmapperError;
  }
  const n = parseInt(value, 16);
  if (value !== numberToPaddedEightMapper(n)) {
    throw sharedUnmapperError;
  }
  return n;
}
