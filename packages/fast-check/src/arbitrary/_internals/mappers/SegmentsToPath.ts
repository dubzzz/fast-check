import { assertUnmappable } from '../helpers/SharedUnmapperError.js';

export function segmentsToPathMapper(segments: string[]): string {
  let path = '';
  for (let index = 0; index !== segments.length; ++index) {
    path += '/' + segments[index];
  }
  return path;
}

export function segmentsToPathUnmapper(value: unknown): string[] {
  assertUnmappable(typeof value === 'string');
  assertUnmappable(value.length === 0 || value[0] === '/');
  return value.split('/').splice(1);
}
