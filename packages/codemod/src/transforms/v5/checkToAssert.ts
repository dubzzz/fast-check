import { printSource } from '../printSource.js';
import type { API, ASTPath, FileInfo, Identifier, JSCodeshift, Statement } from 'jscodeshift';
import { findBinding, importedName, isReference } from '../fastCheck.js';
import { reportUnsupported } from '../reportUnsupported.js';
import { parseSource } from '../parseSource.js';

function isStatementInList(j: JSCodeshift, path: ASTPath): boolean {
  return j.Program.check(path.parent.node) || j.BlockStatement.check(path.parent.node);
}

type Usage = 'await' | 'promise' | 'sync' | 'unknown';

function classifyUse(j: JSCodeshift, path: ASTPath): Usage {
  const parent = path.parent.node;
  if (j.AwaitExpression.check(parent)) {
    return 'await';
  }
  if (!j.MemberExpression.check(parent) || parent.object !== path.node || parent.optional) {
    return 'unknown';
  }
  const name =
    !parent.computed && j.Identifier.check(parent.property)
      ? parent.property.name
      : parent.computed && j.StringLiteral.check(parent.property)
        ? parent.property.value
        : undefined;
  if (name === undefined) {
    return 'unknown';
  }
  return ['then', 'catch', 'finally'].includes(name) ? 'promise' : 'sync';
}

export default function transform(file: FileInfo, api: API): string {
  const typed = /\.[cm]?tsx?$/.test(file.path);
  const j = api.jscodeshift.withParser(/\.[cm]?ts$/.test(file.path) ? 'ts' : 'tsx');
  const root = parseSource(j, file.source);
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
  function bindingUses(binding: Identifier, seen = new Set<Identifier>()): Usage[] {
    if (seen.has(binding)) {
      return ['unknown'];
    }
    seen.add(binding);
    return references(binding).flatMap((ref) => {
      const declarator = ref.parent.node;
      const declaration = ref.parent.parent;
      if (
        j.VariableDeclarator.check(declarator) &&
        declarator.init === ref.node &&
        j.Identifier.check(declarator.id) &&
        j.VariableDeclaration.check(declaration.node) &&
        declaration.node.kind === 'const' &&
        !j.ExportNamedDeclaration.check(declaration.parent.node)
      ) {
        return bindingUses(declarator.id, seen);
      }
      return [classifyUse(j, ref)];
    });
  }
  function statements(source: string) {
    return j(source).find(j.Program).get().node.body;
  }
  function replaceStatement(path: ASTPath<Statement>, source: string | Statement[]) {
    const replacement = typeof source === 'string' ? statements(source) : source;
    replacement[0].comments = path.node.comments;
    path.replace(...replacement);
    changed = true;
  }

  for (const path of root.find(j.CallExpression).paths()) {
    const { callee, arguments: args } = path.node;
    if (importedName(j, path, callee) !== 'check') {
      continue;
    }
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
        const uses = bindingUses(declarator.id);
        const promise = uses.includes('promise');
        const sync = uses.includes('sync');
        if ((promise && sync) || uses.includes('unknown') || (!promise && !sync)) {
          report(
            promise && sync
              ? 'Cannot migrate a result used both synchronously and through promise methods.'
              : 'Indirect or uncertain result consumption or an unused result requires manual migration.',
          );
          continue;
        }
        if (promise) {
          const name = freshName('runDetails');
          const [declaration, assertion] = statements(capture(name, false));
          const pending = j.callExpression(j.memberExpression(assertion.expression, j.identifier('then')), [
            j.arrowFunctionExpression([], j.identifier(name)),
          ]);
          replaceStatement(statement, [
            declaration,
            j.variableDeclaration('const', [j.variableDeclarator(declarator.id, pending)]),
          ]);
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
      const out = freshName('out');
      const execution = freshName('execution');
      const result = freshName('result');
      replaceStatement(
        path.parent,
        `let ${out}${type('!: ' + namespace + '.RunDetails<unknown>')};
const ${execution} = ${namespace}.assert(${property.name}, {
  noDefaultPlugins: true,
  plugins: [
    () => ({
      onAllRunsComplete(${result}) {
        ${out} = ${result};
      },
    }),
  ],
});
if (${execution} === undefined) {
  return ${out};
}
return ${execution}.then(() => ${out});`,
      );
      continue;
    }
    report('This check() expression requires manual migration.');
  }
  return changed ? printSource(root, file.source) : file.source;
}
