import type { API, FileInfo } from 'jscodeshift';
import preUpgrade from './preUpgrade.js';
import sample from './sample.js';
import statistics from './statistics.js';

export default function transform(file: FileInfo, api: API): string {
  const transforms = [preUpgrade, sample, statistics];
  let source = file.source;
  for (const transform of transforms) {
    source = transform({ ...file, source }, api);
  }
  return source;
}
