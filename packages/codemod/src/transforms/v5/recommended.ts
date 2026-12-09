import type { API, FileInfo } from 'jscodeshift';
import asyncPropertyToProperty from '../v6/asyncPropertyToProperty.js';
import minimal from './minimal.js';

export default function transform(file: FileInfo, api: API): string {
  const transforms = [minimal, asyncPropertyToProperty];
  let source = file.source;
  for (const transform of transforms) {
    source = transform({ ...file, source }, api);
  }
  return source;
}
