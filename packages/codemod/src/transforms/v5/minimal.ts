import type { API, FileInfo } from 'jscodeshift';
import preUpgrade from './preUpgrade.js';
import sample from './sample.js';
import statistics from './statistics.js';

export default function transform(file: FileInfo, api: API): string {
  return [preUpgrade, sample, statistics].reduce(
    (source, transform) => transform({ ...file, source }, api),
    file.source,
  );
}
