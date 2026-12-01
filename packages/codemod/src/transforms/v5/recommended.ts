import type { API, FileInfo } from 'jscodeshift';
import asyncPropertyToProperty from '../v6/asyncPropertyToProperty.js';
import minimal from './minimal.js';

export default function transform(file: FileInfo, api: API): string {
  return asyncPropertyToProperty({ ...file, source: minimal(file, api) }, api);
}
