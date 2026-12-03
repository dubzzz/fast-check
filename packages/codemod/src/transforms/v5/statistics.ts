import type {
  API,
  ASTPath,
  ArrowFunctionExpression,
  CallExpression,
  FileInfo,
  FunctionExpression,
  Identifier,
  JSCodeshift,
} from 'jscodeshift';
import { callsInsideOut } from '../calls.js';
import { isFunctionExpression } from '../ast.js';
import { findBinding, findFunctionOrConstDeclaration } from '../bindings.js';
import { isNamedFastCheckMember } from '../fastCheck.js';
import { applySamplingOptions, prepareSamplingCall, samplingOptions } from '../sampling.js';
import { parseFile, type Report } from '../transformFile.js';

// A parameter that is a plain identifier, as in `function f(logger)`, so that `logger` holds the argument as passed.
// Destructured parameters, rest parameters and parameters with a default value are rejected.
function isIdentifierParameter(j: JSCodeshift, path: ASTPath<Identifier>): boolean {
  return path.parentPath?.name === 'params' && j.Function.check(path.parent.node);
}

// A logger is a function or undefined, and v4 and logStatistics both fall back to console.log on undefined: the
// reference only has to keep its value until logStatistics reads it, once the statistics are awaited.
function canMoveLogger(
  j: JSCodeshift,
  path: ASTPath,
  log: unknown,
): log is Identifier | FunctionExpression | ArrowFunctionExpression {
  if (isFunctionExpression(j, log)) {
    return true;
  }
  if (!j.Identifier.check(log)) {
    return false;
  }
  const binding = findBinding(j, path, log.name);
  return (
    findFunctionOrConstDeclaration(j, path, log) !== undefined ||
    (binding !== undefined && isIdentifierParameter(j, binding))
  );
}

function migrateClassifier(j: JSCodeshift, call: CallExpression, report: Report): void {
  const classifier = call.arguments[1];
  if (j.ArrowFunctionExpression.check(classifier) && classifier.params.length === 1) {
    const [arg] = classifier.params;
    if (j.ArrayPattern.check(arg) && !arg.typeAnnotation && arg.elements.every((e) => j.Identifier.check(e))) {
      classifier.params = arg.elements;
      return;
    }
    if (j.Identifier.check(arg) && !arg.typeAnnotation) {
      classifier.params = [j.restElement(arg)];
      return;
    }
  }
  report(call, 'Adapt the property classifier to receive separate arguments.');
}

export default function transform(file: FileInfo, api: API): string {
  const { j, root, report, print } = parseFile(file, api);
  function readStatisticsOptions(path: ASTPath<CallExpression>, property: boolean | undefined) {
    const options = samplingOptions(j, path.node.arguments[2]);
    const log = options?.logger?.value;
    if (options && (!log || canMoveLogger(j, path, log))) {
      return { ...options, log };
    }

    report(path.node, 'Review statistics options and pass the result and original logger to logStatistics.');
    if (property) {
      report(path.node, 'Set noPredicateExecution to true in the statistics options.');
    }
  }

  let changed = false;
  for (const path of callsInsideOut(j, root)) {
    const { callee, arguments: args } = path.node;
    if (!isNamedFastCheckMember(j, path, callee, 'statistics')) {
      continue;
    }
    // An already consumed statistics result can be a v5 call.
    if (!j.ExpressionStatement.check(path.parent.node) || args.length < 2 || args.length > 3) {
      continue;
    }
    const sampling = prepareSamplingCall(j, path, file.path, 'statistics', report);
    if (!sampling) {
      continue;
    }
    changed = true;
    const { result, property } = sampling;
    if (property) {
      migrateClassifier(j, path.node, report);
    }
    const options = readStatisticsOptions(path, property);
    if (!options) {
      path.replace(result);
      continue;
    }
    const { object, logger, log } = options;
    if (logger) {
      object.properties.splice(object.properties.indexOf(logger), 1);
    }
    applySamplingOptions(j, path.node, 2, object, property);
    path.replace(
      j.callExpression(
        j.memberExpression(callee.object, j.identifier('logStatistics')),
        log ? [result, log] : [result],
      ),
    );
  }
  return print(changed);
}
