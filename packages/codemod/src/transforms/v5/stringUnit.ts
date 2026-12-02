import { printSource } from '../printSource.js';
import type { API, ASTPath, CallExpression, FileInfo } from 'jscodeshift';
import { findBinding } from '../fastCheck.js';
import { parseSource } from '../parseSource.js';
import { reportUnsupported } from '../reportUnsupported.js';

export default function transform(file: FileInfo, api: API): string {
  const j = api.jscodeshift.withParser(/\.[cm]?ts$/.test(file.path) ? 'ts' : 'tsx');
  const root = parseSource(j, file.source);
  function arbitraryName(path: ASTPath<CallExpression>): string | undefined {
    const { callee } = path.node;
    const member = j.MemberExpression.check(callee) && !callee.computed ? callee : undefined;
    const receiver = member ? member.object : callee;
    if (!j.Identifier.check(receiver)) {
      return;
    }

    const binding = findBinding(j, path, receiver.name);
    const specifier = binding?.parent.node;
    const declaration = binding?.parent.parent.node;
    if (!j.ImportDeclaration.check(declaration) || declaration.source.value !== 'fast-check') {
      return;
    }
    if (!member && j.ImportSpecifier.check(specifier) && j.Identifier.check(specifier.imported)) {
      return specifier.imported.name;
    }
    if (
      member &&
      j.Identifier.check(member.property) &&
      (j.ImportNamespaceSpecifier.check(specifier) || j.ImportDefaultSpecifier.check(specifier))
    ) {
      return member.property.name;
    }
  }

  let changed = false;

  root.find(j.CallExpression).forEach((path) => {
    const args = path.node.arguments;
    if (args.length !== 1 || !j.ObjectExpression.check(args[0])) {
      return;
    }

    const name = arbitraryName(path);
    const isJson = name === 'json' || name === 'jsonValue';
    if (!isJson && name !== 'object' && name !== 'anything') {
      return;
    }
    const flag = isJson ? 'noUnicodeString' : 'withUnicodeString';
    let property;
    let hasStringUnit = false;
    let hasUnsupportedProperty = false;
    for (const entry of args[0].properties) {
      if (!j.ObjectProperty.check(entry) || entry.computed || !j.Identifier.check(entry.key)) {
        hasUnsupportedProperty = true;
        continue;
      }
      if (entry.key.name === 'stringUnit') {
        hasStringUnit = true;
      }
      if (entry.key.name === flag) {
        if (property) {
          reportUnsupported(api, entry, `Cannot migrate duplicate ${flag} flags; resolve the options manually.`);
          return;
        }
        property = entry;
      }
    }
    if (!property) {
      return;
    }
    if (hasUnsupportedProperty) {
      reportUnsupported(
        api,
        property,
        `Cannot migrate ${flag} in an options object containing spreads or unsupported property keys.`,
      );
      return;
    }
    if (!j.BooleanLiteral.check(property.value)) {
      reportUnsupported(api, property, `Cannot migrate non-literal ${flag}; replace it with stringUnit manually.`);
      return;
    }

    if (hasStringUnit) {
      args[0].properties = args[0].properties.filter((entry) => entry !== property);
    } else {
      const unicode = isJson ? !property.value.value : property.value.value;
      const value = j.stringLiteral(unicode ? 'binary' : 'grapheme-ascii');
      property.key = Object.assign(j.identifier('stringUnit'), { comments: property.key.comments });
      value.comments = property.value.comments;
      property.value = value;
    }
    changed = true;
  });

  return changed ? printSource(root, file.source) : file.source;
}
