import type {
  API,
  ASTPath,
  ArrayExpression,
  CallExpression,
  FileInfo,
  Identifier,
  JSCodeshift,
  ObjectExpression,
} from 'jscodeshift';
import { isStatementInList, isConstIdentifierDeclarator } from './ast.js';
import type { Expression } from './ast.js';
import { withComments } from './comments.js';
import { reserveName, identifierNames } from './names.js';
import { findBinding, referencesOf } from './bindings.js';
import { namedFastCheckExportOrRequire, isAssertionRunner, isFastCheckNamespace } from './fastCheck.js';
import { isSimpleOption, readOptions, setOptionsArgument } from './options.js';
import { parseFile } from './transformFile.js';

// v4 applies these runner wrappers in order, around the property's own lifecycle hooks.
export const runnerPluginNames: readonly string[] = [
  'ignoreEqualValues',
  'skipEqualValues',
  'interruptAfterTimeLimit',
  'unbiased',
  'timeout',
];

type CallPath = ASTPath<CallExpression>;
type Runner = 'assert' | 'check' | 'configureGlobal';

export interface PluginEdit {
  remove: string[];
  shareLocalOptions?: boolean;
  plugins: { value: Expression; when?: Expression }[];
  conflicts?: string[];
  parameters?: Record<string, Expression>;
  property?: Expression;
  apply?: () => void;
  insertBefore?: readonly string[];
}

export interface PluginCall {
  j: JSCodeshift;
  runner: Runner;
  hasCheck: boolean;
  typescript: boolean;
  typeNamespace?: string;
  call: CallExpression;
  path: CallPath;
  options: ReadonlyMap<string, Expression>;
  member: (name: string) => Expression;
  namedFastCheckExport: (call: CallExpression) => string | undefined;
  report: (message: string) => void;
}

// The fast-check plugin built by an element of a plugin list. Conditional plugins are emitted as a spread of a
// conditional array.
function pluginName(j: JSCodeshift, path: CallPath, element: ArrayExpression['elements'][number]): string | undefined {
  const plugin =
    j.SpreadElement.check(element) &&
    j.ConditionalExpression.check(element.argument) &&
    j.ArrayExpression.check(element.argument.consequent)
      ? element.argument.consequent.elements[0]
      : element;
  if (j.CallExpression.check(plugin)) {
    return namedFastCheckExportOrRequire(j, path, plugin.callee);
  }
}

// Whether the reference is the options of a runner, as in `fc.assert(property, options)`.
function isRunnerOptions(j: JSCodeshift, ref: ASTPath<Identifier>): boolean {
  const use = ref.parent;
  return (
    j.CallExpression.check(use.node) &&
    use.node.arguments.length === 2 &&
    use.node.arguments[1] === ref.node &&
    isAssertionRunner(namedFastCheckExportOrRequire(j, use, use.node.callee))
  );
}

// Only rewrite literal constants whose complete set of uses is known.
function constantOptions(
  j: JSCodeshift,
  path: CallPath,
  name: string,
): { object: ASTPath<ObjectExpression>; sharedUses?: CallExpression[] } | undefined {
  const declaration = findBinding(j, path, name)?.parent;
  const statement = declaration?.parent;
  const init = declaration?.node.init;
  if (
    !isConstIdentifierDeclarator(j, declaration) ||
    statement.node.declarations.length !== 1 ||
    statement.node.comments?.length ||
    !isStatementInList(j, statement) ||
    !j.ObjectExpression.check(init) ||
    !init.properties.every((p) => p.type === 'ObjectProperty' && !p.computed && j.Literal.check(p.value))
  ) {
    return undefined;
  }
  const object: ASTPath<ObjectExpression> = declaration.get('init');
  const binding: ASTPath<Identifier> = declaration.get('id');
  const references = referencesOf(j, binding);
  if (references.length === 1) {
    return { object };
  }
  if (binding.node.typeAnnotation || !references.every((ref) => isRunnerOptions(j, ref))) {
    return undefined;
  }
  return { object, sharedUses: references.map((ref) => ref.parent.node) };
}

// Give Recast adjacent property slots so it doesn't add blank lines around multiline values.
function withAdjacentProperties(j: JSCodeshift, object: ObjectExpression): ObjectExpression {
  const [first, last] = object.properties;
  if (
    object.properties.length !== 2 ||
    !j.ObjectProperty.check(first) ||
    !j.ObjectProperty.check(last) ||
    first.comments?.length ||
    last.comments?.length
  ) {
    return object;
  }
  const template = j.template.statement`const options = {
  ${first.key}: ${first.value},
  ${last.key}: ${last.value},
};`;
  return withComments(j(template).find(j.ObjectExpression).nodes()[0], object);
}

export function migratePluginCalls(
  file: FileInfo,
  api: API,
  migrate: (site: PluginCall) => PluginEdit | undefined,
): string {
  const { j, root, report: reportAt, typescript, print } = parseFile(file, api);
  const calls = root
    .find(j.CallExpression)
    .paths()
    .map((path) => ({ path, runner: namedFastCheckExportOrRequire(j, path, path.node.callee) }));
  const runners = calls.map((call) => call.runner);
  const hasCheck = runners.includes('check');
  // Plugins must be installed once: by the only global configuration of the file, and without any reset.
  const singleGlobal =
    runners.filter((runner) => runner === 'configureGlobal').length === 1 && !runners.includes('resetConfigureGlobal');
  const sites = [];
  const globalKeys = new Set<string>();
  const localKeys = new Set<string>();
  const namespace = reserveName(identifierNames(j, root), 'fc');

  for (const { path, runner } of calls) {
    const global = runner === 'configureGlobal';
    const index = global ? 0 : 1;
    const args = path.node.arguments;
    if ((!global && !isAssertionRunner(runner)) || args.length < 1 || args.length > index + 1) {
      continue;
    }
    const argument = args[index];
    const constant = j.Identifier.check(argument) ? constantOptions(j, path, argument.name) : undefined;
    const object = constant?.object.node ?? argument ?? j.objectExpression([]);
    // Shared options are migrated once, from their first use.
    if (!j.ObjectExpression.check(object) || (constant?.sharedUses && constant.sharedUses[0] !== path.node)) {
      continue;
    }
    // 1 when the configuration starts with `...fc.readConfigureGlobal()`: its own options come after that spread.
    const [first] = object.properties;
    const inherited = Number(
      global &&
        first?.type === 'SpreadElement' &&
        first.argument.type === 'CallExpression' &&
        first.argument.arguments.length === 0 &&
        namedFastCheckExportOrRequire(j, path, first.argument.callee) === 'readConfigureGlobal',
    );
    const options = readOptions(j, object.properties.slice(inherited));
    if (!options) {
      continue;
    }
    // The runner is either a named import, as `assert`, or the member of an identifier, as `fc.assert`.
    const { callee } = path.node;
    const receiver = j.MemberExpression.check(callee) && j.Identifier.check(callee.object) ? callee.object : undefined;
    if (constant?.sharedUses && receiver) {
      // A shared initializer can be outside the caller's scope or before a CommonJS require.
      const binding = findBinding(j, path, receiver.name)?.parent;
      if (
        binding?.parent.node.type !== 'ImportDeclaration' ||
        findBinding(j, constant.object, receiver.name)?.parent?.node !== binding.node
      ) {
        continue;
      }
    }
    const member = (name: string) => j.memberExpression(receiver ?? j.identifier(namespace), j.identifier(name));
    const report = (message: string) => reportAt(path.node, message);
    const edit = migrate({
      j,
      runner,
      call: path.node,
      hasCheck,
      typescript,
      typeNamespace: !receiver ? namespace : isFastCheckNamespace(j, path, receiver) ? receiver.name : undefined,
      path,
      options,
      member,
      namedFastCheckExport: (call) => namedFastCheckExportOrRequire(j, path, call.callee),
      report,
    });
    const keys = global ? globalKeys : localKeys;
    for (const key of [...options.keys(), ...(edit?.conflicts ?? [])]) keys.add(key);
    if (edit && (!constant?.sharedUses || edit.shareLocalOptions)) {
      sites.push({ path, global, index, object, options, inherited, member, edit, report, constant });
    }
  }

  let changed = false;
  for (const { path, global, index, object, options, inherited, member, edit, report, constant } of sites) {
    const otherKeys = global ? localKeys : globalKeys;
    const statement = path.parent;
    const existing = options.get('plugins');
    const keys = [...options.keys()];
    const isKept = (key: string) => !edit.remove.includes(key) && !(edit.parameters && key in edit.parameters);
    const retained = object.properties.filter((_, i) => i < inherited || isKept(keys[i - inherited]));
    // What makes the edit unsafe, with the message to report for it.
    const reviews: [unknown, string][] = [
      [
        [...edit.remove, ...(edit.conflicts ?? [])].some((key) => otherKeys.has(key)),
        'Review the local override and global setup together: installed plugins accumulate.',
      ],
      [
        global &&
          !(singleGlobal && j.ExpressionStatement.check(statement.node) && j.Program.check(statement.parent.node)),
        'Review this global configuration: plugins must be installed once.',
      ],
      [
        existing && (global || !j.ArrayExpression.check(existing)),
        'Review the existing plugin list before merging plugins.',
      ],
      // Moving an option past a getter or function call can change the value it reads.
      [
        [...options].some(([key, value]) => key !== 'plugins' && !isSimpleOption(j, value)),
        'Review the evaluation order of this options object.',
      ],
      [
        existing &&
          !isSimpleOption(j, existing) &&
          [...options].some(([key, value]) => edit.remove.includes(key) && j.Identifier.check(value)),
        'Review option evaluation alongside the existing plugin factories.',
      ],
      // Avoid deleting comments attached to an option that disappears.
      [
        object.properties.some((prop) => !retained.includes(prop) && prop.comments?.length),
        'Review the commented options before migrating.',
      ],
    ];
    const review = reviews.find(([unsafe]) => unsafe);
    if (review) {
      report(review[1]);
      continue;
    }
    retained.push(
      ...Object.entries(edit.parameters ?? {}).map(([key, value]) => j.objectProperty(j.identifier(key), value)),
    );
    if (constant && !constant.sharedUses) {
      path.node.arguments[index] = object;
      constant.object.parent.parent.prune();
    }
    edit.apply?.();
    object.properties = retained;
    if (global) {
      const installs = edit.plugins.map(({ value, when }) => {
        const install = j.expressionStatement(j.callExpression(member('installGlobalPlugin'), [value]));
        return when ? j.ifStatement(when, j.blockStatement([install])) : install;
      });
      const statements = [...(retained.length > inherited ? [statement.node] : []), ...installs];
      // configureGlobal({}) also clears previous parameters. Keep it if there is nothing to install.
      if (statements.length) {
        withComments(statements[0], statement.node);
        statement.replace(...statements);
      } else if (inherited && !statement.node.comments?.length) {
        statement.prune();
      }
    } else {
      if (edit.property) {
        path.node.arguments[0] = edit.property;
      }
      if (edit.plugins.length) {
        const array = j.ArrayExpression.check(existing) ? existing : j.arrayExpression([]);
        const elements = edit.plugins.map(({ value, when }) =>
          when
            ? j.spreadElement(j.conditionalExpression(when, j.arrayExpression([value]), j.arrayExpression([])))
            : value,
        );
        const before = array.elements.findIndex((item) => edit.insertBefore?.includes(pluginName(j, path, item) ?? ''));
        array.elements.splice(before === -1 ? array.elements.length : before, 0, ...elements);
        if (!existing) {
          object.properties.push(j.objectProperty(j.identifier('plugins'), array));
        }
      }
      if (!constant?.sharedUses) {
        const adjacent = edit.plugins.length && edit.parameters?.noDefaultPlugins;
        setOptionsArgument(path.node, index, adjacent ? withAdjacentProperties(j, object) : object);
      } else if (object.properties.length === 0) {
        for (const use of constant.sharedUses) use.arguments.splice(index, 1);
        constant.object.parent.parent.prune();
      }
    }
    changed = true;
  }

  // The namespace is a fresh name: the file holds it only once an edit relying on it got applied.
  if (changed && root.find(j.Identifier, { name: namespace }).size()) {
    const first = root.find(j.ImportDeclaration, { source: { value: 'fast-check' } }).paths()[0];
    first.insertAfter(
      j.importDeclaration([j.importNamespaceSpecifier(j.identifier(namespace))], j.stringLiteral('fast-check')),
    );
  }
  return print(changed);
}
