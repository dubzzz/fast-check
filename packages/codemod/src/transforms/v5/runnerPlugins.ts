import type { API, FileInfo } from 'jscodeshift';
import { callResultPath } from '../calls.js';
import { callbackStatements, resolveCallback, usesReceiver } from '../callbacks.js';
import { migratePluginCalls, runnerPluginNames, type PluginCall, type PluginEdit } from '../pluginMigration.js';
import { isFunctionExpression, type Expression } from '../ast.js';

function reporting(site: PluginCall): PluginEdit | undefined {
  const { j, options, runner, report } = site;
  const custom = ['reporter', 'asyncReporter'].filter((key) => options.has(key));
  if (!custom.length) {
    return { remove: [], plugins: [] };
  }
  const format = options.get('includeErrorInReport');
  // v4 bypasses the default reporter, but still evaluates the option expression.
  const remove = format && j.BooleanLiteral.check(format) ? [...custom, 'includeErrorInReport'] : custom;
  if (runner === 'check') {
    if (custom.length > 1) {
      return undefined;
    }
    const callback = options.get(custom[0]);
    if (!isFunctionExpression(j, callback)) {
      return undefined;
    }
    return { remove, plugins: [] };
  }
  if (custom.length > 1 || options.has('noDefaultPlugins') || (runner === 'configureGlobal' && site.hasCheck)) {
    report('Review the reporting policy and its consumers before installing a completion hook.');
    return undefined;
  }
  const callback = options.get(custom[0]) as Expression;
  if (!j.Identifier.check(callback) && !isFunctionExpression(j, callback)) {
    report('Review the expression that supplies the custom reporter.');
    return undefined;
  }
  const known = resolveCallback(j, site.path, callback);
  if (!known) {
    report('Review the reporter reference: it may change or resolve to undefined.');
    return undefined;
  }
  if (usesReceiver(j, known)) {
    report('Review the custom reporter: v5 changes its receiver.');
    return undefined;
  }

  // An interrupt plugin that throws would bypass the reporter's decision to accept a failure.
  // Present the legacy failed result to the callback without mutating details seen by other plugins.
  let handler = callback;
  const mark = options.get('markInterruptAsFailure');
  if (mark && !(j.BooleanLiteral.check(mark) && !mark.value)) {
    if (!j.BooleanLiteral.check(mark) || !isFunctionExpression(j, callback)) {
      return undefined;
    }
    const [details] = callback.params;
    if (!j.Identifier.check(details) || callback.params.length !== 1) {
      return undefined;
    }
    const id = j.identifier(details.name);
    const field = (name: string) => j.memberExpression(id, j.identifier(name));
    const body = callbackStatements(j, callback.body);
    const asFailure = j.objectExpression([
      j.spreadElement(id),
      j.objectProperty(j.identifier('failed'), j.booleanLiteral(true)),
      j.objectProperty(j.identifier('interrupted'), j.booleanLiteral(true)),
    ]);
    // Copy the callback: another global/local setting may still veto this edit.
    const guard = j.ifStatement(
      j.logicalExpression('&&', field('interrupted'), j.unaryExpression('!', field('failed'))),
      j.blockStatement([j.expressionStatement(j.assignmentExpression('=', id, asFailure))]),
    );
    handler = { ...callback, body: j.blockStatement([guard, ...body]), expression: false };
  }
  const factory = j.arrowFunctionExpression(
    [],
    j.objectExpression([j.objectProperty(j.identifier('onAllRunsComplete'), handler)]),
  );
  if (runner === 'configureGlobal' && site.typescript) {
    // installGlobalPlugin accepts a union of factory types, so its hook needs a contextual type.
    const plugin = j.identifier('PluginInstance');
    const args = j.tsTypeParameterInstantiation([j.tsUnknownKeyword()]);
    factory.returnType = j.tsTypeAnnotation(
      site.typeNamespace
        ? j.tsTypeReference(j.tsQualifiedName(j.identifier(site.typeNamespace), plugin), args)
        : j.tsImportType(j.stringLiteral('fast-check'), plugin, args),
    );
  }
  return {
    remove,
    conflicts: ['reporter', 'asyncReporter', 'markInterruptAsFailure'],
    plugins: [{ value: factory }],
    parameters: { noDefaultPlugins: j.booleanLiteral(true) },
  };
}

function runnerPlugins(site: PluginCall): PluginEdit | undefined {
  const { j, member, options, report, runner, call } = site;
  const reportingEdit = reporting(site);
  if (!reportingEdit) {
    return undefined;
  }
  const remove = runnerPluginNames.filter((name) => options.has(name));
  if (options.has('skipAllAfterTimeLimit')) {
    report('skipAllAfterTimeLimit has no equivalent skipping plugin.');
    return undefined;
  }
  const markFailure = options.get('markInterruptAsFailure');
  const customReporter = options.has('reporter') || options.has('asyncReporter');
  if (markFailure && !options.has('interruptAfterTimeLimit')) {
    report('Review the interruption policy without an explicit time limit.');
    return undefined;
  }
  const emptyLocalOptions =
    runner !== 'configureGlobal' &&
    call.arguments.length === 2 &&
    options.size === 0 &&
    !call.arguments[1].comments?.length;
  if (!remove.length && !reportingEdit.remove.length && !emptyLocalOptions) {
    return undefined;
  }

  const plugins: PluginEdit['plugins'] = [];
  for (const name of remove) {
    const value = options.get(name) as Expression;
    if (name === 'timeout' || name === 'interruptAfterTimeLimit') {
      let when: Expression | undefined;
      if (j.Identifier.check(value)) {
        when = j.binaryExpression('!==', value, j.unaryExpression('void', j.numericLiteral(0)));
      } else if (!j.NumericLiteral.check(value)) {
        report('Review the time limit expression before moving it into a plugin.');
        return undefined;
      }
      const args: Expression[] = [value];
      if (
        name === 'interruptAfterTimeLimit' &&
        runner === 'assert' &&
        !customReporter &&
        markFailure &&
        !(j.BooleanLiteral.check(markFailure) && !markFailure.value)
      ) {
        args.push(j.objectExpression([j.objectProperty(j.identifier('failOnInterrupt'), markFailure)]));
      }
      plugins.push({ value: j.callExpression(member(name), args), when });
    } else if (!j.BooleanLiteral.check(value) || value.value) {
      plugins.push({
        value: j.callExpression(member(name), []),
        when: j.BooleanLiteral.check(value) ? undefined : j.binaryExpression('===', value, j.booleanLiteral(true)),
      });
    }
  }
  // When callers read check's result, v4 must mark the interruption without throwing from a hook.
  const ignoresCheckResult =
    runner === 'check' && j.ExpressionStatement.check(callResultPath(j, site.path).parent.node);
  if (
    markFailure &&
    (runner === 'assert' ||
      ignoresCheckResult ||
      (runner === 'configureGlobal' && customReporter) ||
      (j.BooleanLiteral.check(markFailure) && !markFailure.value))
  ) {
    remove.push('markInterruptAsFailure');
  }
  return {
    remove: [...remove, ...reportingEdit.remove],
    plugins: [...plugins, ...reportingEdit.plugins],
    parameters: reportingEdit.parameters,
    shareLocalOptions: !markFailure && !reportingEdit.remove.length,
    conflicts: [
      ...(reportingEdit.conflicts ?? []),
      ...(remove.includes('interruptAfterTimeLimit') ? ['markInterruptAsFailure'] : []),
    ],
  };
}

export default function transform(file: FileInfo, api: API): string {
  return migratePluginCalls(file, api, runnerPlugins);
}
