import type { API, ASTPath, FileInfo, Identifier, JSCodeshift, Statement } from 'jscodeshift';
import { findBinding, importedName, isReference } from '../fastCheck.js';
import { reportUnsupported } from '../reportUnsupported.js';

function isStatementInList(j: JSCodeshift, path: ASTPath): boolean {
  return j.Program.check(path.parent.node) || j.BlockStatement.check(path.parent.node);
}

function classifyUse(j: JSCodeshift, path: ASTPath): 'await' | 'promise' | 'sync' | 'unknown' {
  const parent = path.parent.node;
  if (j.AwaitExpression.check(parent)) return 'await';
  if (!j.MemberExpression.check(parent) || parent.object !== path.node || parent.optional) return 'unknown';
  const name =
    !parent.computed && j.Identifier.check(parent.property)
      ? parent.property.name
      : parent.computed && j.StringLiteral.check(parent.property)
        ? parent.property.value
        : undefined;
  if (name === undefined) return 'unknown';
  return ['then', 'catch', 'finally'].includes(name) ? 'promise' : 'sync';
}

export default function transform(file: FileInfo, api: API): string {
  const typed = /\.[cm]?tsx?$/.test(file.path);
  const j = api.jscodeshift.withParser(/\.[cm]?ts$/.test(file.path) ? 'ts' : 'tsx');
  const root = j(file.source);
  let changed = false;
  const names = new Set(
    root
      .find(j.Identifier)
      .nodes()
      .map((node) => node.name),
  );
  function freshName(base: string): string {
    let name = base;
    for (let suffix = 2; names.has(name); ++suffix) name = base + suffix;
    names.add(name);
    return name;
  }
  function references(binding: Identifier) {
    return root
      .find(j.Identifier, { name: binding.name })
      .filter(
        (ref) => ref.node !== binding && isReference(j, ref) && findBinding(j, ref, binding.name)?.node === binding,
      )
      .paths();
  }
  function statements(source: string) {
    return j(source).find(j.Program).get().node.body;
  }
  function replaceStatement(path: ASTPath<Statement>, source: string) {
    const replacement = statements(source);
    replacement[0].comments = path.node.comments;
    path.replace(...replacement);
    changed = true;
  }

  for (const path of root.find(j.CallExpression).paths()) {
    const { callee, arguments: args } = path.node;
    if (importedName(j, path, callee) !== 'check') continue;
    const report = (message: string) => reportUnsupported(api, path.node, message);
    const property = args[0];
    if (
      !j.MemberExpression.check(callee) ||
      !j.Identifier.check(callee.object) ||
      path.node.optional ||
      args.length !== 1 ||
      !j.Identifier.check(property)
    ) {
      report('Only namespace check() calls with a property identifier and no options are supported.');
      continue;
    }
    const namespace = callee.object.name;
    const type = (annotation: string) => (typed ? annotation : '');
    const detailsType = `${namespace}.RunDetails<ReturnType<typeof ${property.name}.generate>['value']>`;
    const capture = (name: string, awaited: boolean) => {
      const result = freshName('result');
      return `let ${name}${type('!: ' + detailsType)};
${awaited ? 'await ' : ''}${namespace}.assert(${property.name}, {
  noDefaultPlugins: true,
  plugins: [() => ({ onAllRunsComplete(${result}) { ${name} = ${result}; } })],
});`;
    };

    const awaited = j.AwaitExpression.check(path.parent.node);
    const value = awaited ? path.parent : path;
    const declarator = value.parent.node;
    if (j.VariableDeclarator.check(declarator) && declarator.init === value.node) {
      const statement = value.parent.parent;
      if (
        !j.Identifier.check(declarator.id) ||
        !j.VariableDeclaration.check(statement.node) ||
        statement.node.kind !== 'const' ||
        statement.node.declarations.length !== 1 ||
        !isStatementInList(j, statement)
      ) {
        report('Only standalone const declarations with a single result binding are supported.');
        continue;
      }
      if (!awaited) {
        const uses = references(declarator.id).map((ref) => classifyUse(j, ref));
        const promise = uses.includes('promise');
        const sync = uses.includes('sync');
        if (promise || uses.includes('unknown') || !sync) {
          report(
            promise && sync
              ? 'Cannot migrate a result used both synchronously and through promise methods.'
              : 'Indirect or uncertain result consumption or an unused result requires manual migration.',
          );
          continue;
        }
      }
      replaceStatement(statement, capture(declarator.id.name, awaited));
      continue;
    }

    const member = path.parent.node;
    const then = path.parent.parent;
    if (
      j.MemberExpression.check(member) &&
      member.object === path.node &&
      !member.computed &&
      !member.optional &&
      j.Identifier.check(member.property) &&
      member.property.name === 'then' &&
      j.CallExpression.check(then.node) &&
      then.node.callee === member &&
      !then.node.optional
    ) {
      const callback = then.node.arguments[0];
      const statement = then.parent;
      if (
        then.node.arguments.length !== 1 ||
        !j.ArrowFunctionExpression.check(callback) ||
        callback.params.length !== 1 ||
        !j.Identifier.check(callback.params[0]) ||
        !j.BlockStatement.check(callback.body) ||
        !j.ExpressionStatement.check(statement.node) ||
        !isStatementInList(j, statement)
      ) {
        report('Only standalone .then() calls with a single arrow callback and result parameter are supported.');
        continue;
      }
      const param = callback.params[0];
      const uses = references(param);
      const boundNodes = new Set([param, ...uses.map((ref) => ref.node)]);
      const collides = root.find(j.Identifier, { name: param.name }).some((ref) => !boundNodes.has(ref.node));
      const name = collides ? freshName(param.name) : param.name;
      const [declaration, assertion] = statements(capture(name, false));
      for (const ref of uses) ref.node.name = name;
      callback.params = [];
      path.replace(assertion.expression);
      assertion.expression = then.node;
      declaration.comments = statement.node.comments;
      statement.replace(declaration, assertion);
      changed = true;
      continue;
    }

    if (j.ReturnStatement.check(path.parent.node) && isStatementInList(j, path.parent)) {
      const stillSync = freshName('stillSync');
      const done = freshName('done');
      const syncOut = freshName('syncOut');
      const resolve = freshName('resolve');
      const asyncOut = freshName('asyncOut');
      const resolver = freshName('r');
      const result = freshName('result');
      replaceStatement(
        path.parent,
        `let ${stillSync} = true;
let ${done} = false;
let ${syncOut}${type('!: ' + namespace + '.RunDetails<unknown>')};
let ${resolve}${type('!: (result: typeof ' + syncOut + ') => void')};
const ${asyncOut} = new Promise${type('<typeof ' + syncOut + '>')}((${resolver}) => (${resolve} = ${resolver}));

${namespace}.assert(${property.name}, {
  noDefaultPlugins: true,
  plugins: [
    () => ({
      onAllRunsComplete(${result}) {
        ${done} = true;
        if (${stillSync}) {
          ${syncOut} = ${result};
        }
        ${resolve}(${result});
      },
    }),
  ],
});
if (${done}) {
  return ${syncOut};
}
${stillSync} = false;
return ${asyncOut};`,
      );
      continue;
    }
    report('This check() expression requires manual migration.');
  }
  return changed ? root.toSource({ quote: 'single' }) : file.source;
}
