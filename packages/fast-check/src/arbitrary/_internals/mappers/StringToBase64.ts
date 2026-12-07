import { sharedUnmapperError } from '../helpers/SharedUnmapperError.js';

/** s is supposed to be composed of valid base64 values, not any '=' */
export function stringToBase64Mapper(s: string): string {
  switch (s.length % 4) {
    case 0:
      return s;
    case 3:
      return `${s}=`;
    case 2:
      return `${s}==`;
    default:
      return s.substring(1); // remove one extra char to get to %4 == 0
  }
}

export function stringToBase64Unmapper(value: unknown): string {
  if (typeof value !== 'string' || value.length % 4 !== 0) {
    throw sharedUnmapperError;
  }
  const lastTrailingIndex = value.indexOf('=');
  if (lastTrailingIndex === -1) {
    return value; // no trailing "="
  }
  const numTrailings = value.length - lastTrailingIndex;
  if (numTrailings > 2) {
    throw sharedUnmapperError;
  }
  return value.substring(0, lastTrailingIndex);
}
