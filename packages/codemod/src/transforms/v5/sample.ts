import type { API, FileInfo } from 'jscodeshift';
import { callsInsideOut, planAwait } from '../calls.js';
import { namedFastCheckExport } from '../fastCheck.js';
import { isPropertyInput, samplingOptions } from '../sampling.js';
import { parseFile } from '../transformFile.js';

export default function transform(file: FileInfo, api: API): string {
  let changed = false;
  const { j, root, report, print } = parseFile(file, api);
  for (const path of callsInsideOut(j, root)) {
    const { callee, arguments: args } = path.node;
    if (namedFastCheckExport(j, path, callee) !== 'sample') {
      continue;
    }
    const awaited = j.AwaitExpression.check(path.parent.node);
    const result = awaited
      ? path.parent.node
      : planAwait(j, path, file.path, report, 'Cannot await sample() in this synchronous context.')?.();
    if (!result) {
      continue;
    }
    const property = isPropertyInput(j, path);
    const params = args[1];
    if (property === undefined) {
      report(path.node, 'If the sample input is a property, set noPredicateExecution to true.');
    }
    if (!awaited) {
      path.replace(result);
      changed = true;
    }
    if (args.length > 2) {
      continue;
    }
    const options = samplingOptions(j, params);
    if (!options) {
      continue;
    }
    const { opts, keys } = options;
    if (keys.includes('logger')) {
      continue;
    }
    if (property) {
      opts.properties.push(j.objectProperty(j.identifier('noPredicateExecution'), j.booleanLiteral(true)));
      changed = true;
    }
    if (opts.properties.length && opts !== params) {
      args[1] = opts;
      changed = true;
    } else if (!opts.properties.length && params) {
      args.splice(1, 1);
      changed = true;
    }
  }
  return print(changed);
}
