import type {
  ASTPath,
  AwaitExpression,
  CallExpression,
  JSCodeshift,
  ObjectExpression,
  ObjectProperty,
} from 'jscodeshift';
import { planAwait } from './calls.js';
import { constantInputNamedFactory, isPropertyFactory } from './fastCheck.js';
import { inspectOptions, setOptionsArgument } from './options.js';
import type { Report } from './transformFile.js';

export function prepareSamplingCall(
  j: JSCodeshift,
  path: ASTPath<CallExpression>,
  filename: string,
  method: 'sample' | 'statistics',
  report: Report,
): { result: AwaitExpression; property: boolean | undefined } | undefined {
  const result = j.AwaitExpression.check(path.parent.node)
    ? path.parent.node
    : planAwait(j, path, filename, report, `Cannot await ${method}() in this synchronous context.`)?.();
  if (!result) {
    return;
  }

  // Only a fast-check call establishes the kind of input. A name does not: a parameter named `arb` can receive a
  // property, whose predicate v5 runs unless noPredicateExecution is set.
  const factory = constantInputNamedFactory(j, path.get('arguments', 0));
  if (factory !== undefined) {
    return { result, property: isPropertyFactory(factory) };
  }

  report(
    path.node,
    method === 'sample'
      ? 'If the sample input is a property, set noPredicateExecution to true.'
      : 'If the input is a property, set noPredicateExecution to true and adapt the classifier to receive separate arguments.',
  );
  return { result, property: undefined };
}

export function samplingOptions(
  j: JSCodeshift,
  params: CallExpression['arguments'][number] | undefined,
): { object: ObjectExpression; logger?: ObjectProperty } | undefined {
  // A number is the number of runs, and no parameter is the same as no option.
  const object = j.NumericLiteral.check(params)
    ? j.objectExpression([j.objectProperty(j.identifier('numRuns'), params)])
    : (params ?? j.objectExpression([]));
  if (!j.ObjectExpression.check(object)) {
    return;
  }
  const { named } = inspectOptions(j, object);
  // As many names as properties: none is unsupported and none comes twice.
  if (named.size !== object.properties.length || named.has('noPredicateExecution')) {
    return;
  }
  return { object, logger: named.get('logger')?.[0] };
}

export function applySamplingOptions(
  j: JSCodeshift,
  call: CallExpression,
  index: number,
  options: ObjectExpression,
  property: boolean | undefined,
): boolean {
  if (property) {
    options.properties.push(j.objectProperty(j.identifier('noPredicateExecution'), j.booleanLiteral(true)));
  }
  return setOptionsArgument(call, index, options) || property === true;
}
