import type { API, FileInfo } from 'jscodeshift';
import { withComments } from '../comments.js';
import { findBinding, renameReferences } from '../bindings.js';
import { memberName } from '../fastCheck.js';
import { parseFile } from '../transformFile.js';
import { isVariable } from '../ast.js';

export default function transform(file: FileInfo, api: API): string {
  const { j, root, print } = parseFile(file, api);
  let changed = false;
  const propertyInUse = root.find(j.Identifier, { name: 'property' }).some((path) => isVariable(j, path));

  root.find(j.MemberExpression).forEach((path) => {
    const key = path.node.property;
    if (j.Identifier.check(key) && memberName(j, path, path.node) === 'asyncProperty') {
      key.name = 'property';
      changed = true;
    }
  });
  root.find(j.ImportDeclaration, { source: { value: 'fast-check' } }).forEach(({ node }) => {
    node.specifiers = node.specifiers?.map((specifier) => {
      if (!j.ImportSpecifier.check(specifier) || specifier.imported.name !== 'asyncProperty') {
        return specifier;
      }
      let local = specifier.local;
      if (local?.name === 'asyncProperty' && !propertyInUse) {
        const references = root
          .find(j.Identifier, { name: 'asyncProperty' })
          .filter((path) => isVariable(j, path) && findBinding(j, path, 'asyncProperty')?.parent.node === specifier);
        renameReferences(j, references.paths(), 'property');
        local = j.identifier('property');
      }
      changed = true;
      const renamed = withComments(j.importSpecifier(j.identifier('property'), local), specifier);
      if ('importKind' in specifier) {
        Object.assign(renamed, { importKind: specifier.importKind });
      }
      return renamed;
    });
  });
  return print(changed);
}
