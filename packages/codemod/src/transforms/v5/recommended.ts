import type { API, FileInfo } from 'jscodeshift';
import asyncPropertyToProperty from '../v6/asyncPropertyToProperty.js';
import minimal from './minimal.js';

export default function transform(file: FileInfo, api: API): string {
  return [minimal, asyncPropertyToProperty].reduce(
    (source, transform) => transform({ ...file, source }, api),
    file.source,
  );
}
