import type {
  API,
  ASTPath,
  ArrowFunctionExpression,
  FileInfo,
  FunctionExpression,
  Identifier,
  JSCodeshift,
} from 'jscodeshift';
import { isFunctionExpression, isIdentifierParameter } from '../ast.js';
import { allowAwait } from '../allowAwait.js';
import { findBinding, findFunctionOrConstDeclaration } from '../bindings.js';
import { memberName } from '../fastCheck.js';
import { isPropertyInput, samplingOptions } from '../sampling.js';
import { parseFile } from '../transformFile.js';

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
  // A logger is a function or undefined, and v4 and logStatistics both fall back to console.log on undefined: the
  // reference only has to keep its value until logStatistics reads it, once the statistics are awaited.
  const binding = findBinding(j, path, log.name);
  return (
    findFunctionOrConstDeclaration(j, path, log) !== undefined ||
    (binding !== undefined && isIdentifierParameter(j, binding))
  );
}

function migrateClassifier(j: JSCodeshift, classifier: unknown): boolean {
  if (!j.ArrowFunctionExpression.check(classifier) || classifier.params.length !== 1) {
    return false;
  }
  const arg = classifier.params[0];
  if ('typeAnnotation' in arg && arg.typeAnnotation) {
    return false;
  }
  if (j.ArrayPattern.check(arg) && arg.elements.every((e) => j.Identifier.check(e))) {
    classifier.params = arg.elements.filter((e) => j.Identifier.check(e));
  } else if (j.Identifier.check(arg)) {
    classifier.params = [j.restElement(arg)];
  } else {
    return false;
  }
  return true;
}

export default function transform(file: FileInfo, api: API): string {
  let changed = false;
  const { j, root, report, print } = parseFile(file, api);
  for (const path of root.find(j.CallExpression).paths().reverse()) {
    const { callee, arguments: args } = path.node;
    if (memberName(j, path, callee) !== 'statistics' || !j.MemberExpression.check(callee)) {
      continue;
    }
    // An already consumed statistics result can be a v5 call.
    if (!j.ExpressionStatement.check(path.parent.node) || args.length < 2) {
      continue;
    }
    if (args.length > 3) {
      continue;
    }
    if (!allowAwait(j, path, file.path)) {
      report(path.node, 'Cannot await statistics() in this synchronous context.');
      continue;
    }
    const property = isPropertyInput(j, path);
    if (property === undefined) {
      report(
        path.node,
        'If the input is a property, set noPredicateExecution to true and adapt the classifier to receive separate arguments.',
      );
    }
    if (property && !migrateClassifier(j, args[1])) {
      report(path.node, 'Adapt the property classifier to receive separate arguments.');
    }
    const params = args[2];
    const options = samplingOptions(j, params);
    const logger = options?.opts.properties[options.keys.indexOf('logger')];
    const log = j.ObjectProperty.check(logger) ? logger.value : undefined;
    changed = true;
    const result = j.awaitExpression(path.node);
    if (!options || (log && !canMoveLogger(j, path, log))) {
      report(path.node, 'Review statistics options and pass the result and original logger to logStatistics.');
      if (property) {
        report(path.node, 'Set noPredicateExecution to true in the statistics options.');
      }
      path.replace(result);
      continue;
    }
    const { opts, keys } = options;
    if (logger) {
      opts.properties.splice(keys.indexOf('logger'), 1);
    }
    if (property) {
      opts.properties.push(j.objectProperty(j.identifier('noPredicateExecution'), j.booleanLiteral(true)));
    }
    if (opts.properties.length) {
      args[2] = opts;
    } else if (params) {
      args.splice(2, 1);
    }
    path.replace(
      j.callExpression(
        j.memberExpression(callee.object, j.identifier('logStatistics')),
        log ? [result, log] : [result],
      ),
    );
  }
  return print(changed);
}
