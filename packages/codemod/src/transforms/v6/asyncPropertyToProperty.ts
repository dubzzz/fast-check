import type { API, FileInfo } from 'jscodeshift';
import { referencesOf, renameReferences } from '../bindings.js';
import { isNamedFastCheckMember } from '../fastCheck.js';
import { namedImports, renameImport } from '../imports.js';
import { parseFile } from '../transformFile.js';
import { isVariable } from '../ast.js';

export default function transform(file: FileInfo, api: API): string {
  const { j, root, print } = parseFile(file, api);
  let changed = false;
  const propertyInUse = root.find(j.Identifier, { name: 'property' }).some((path) => isVariable(j, path));

  root.find(j.MemberExpression).forEach((path) => {
    if (isNamedFastCheckMember(j, path, path.node, 'asyncProperty')) {
      path.node.property.name = 'property';
      changed = true;
    }
  });
  const imports = root.find(j.ImportDeclaration);
  namedImports(j, imports, 'fast-check', 'asyncProperty').forEach((path) => {
    const specifier = path.node;
    let local = specifier.local;
    if (local?.name === 'asyncProperty' && !propertyInUse) {
      const references = referencesOf(j, path.get('local'));
      renameReferences(j, references, 'property');
      local = j.identifier('property');
    }
    changed = true;
    path.replace(renameImport(j, specifier, 'property', local));
  });
  return print(changed);
}
