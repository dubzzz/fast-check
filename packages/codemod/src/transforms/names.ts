import type { Collection, JSCodeshift } from 'jscodeshift';

export function identifierNames(j: JSCodeshift, root: Collection): Set<string> {
  return new Set(
    root
      .find(j.Identifier)
      .nodes()
      .map((node) => node.name),
  );
}

export function reserveName(names: Set<string>, base: string): string {
  let name = base;
  for (let i = 2; names.has(name); ++i) name = base + i;
  names.add(name);
  return name;
}

export function reserveNameWithSuffix(names: Set<string>, base: string, suffix: string): string {
  if (!suffix) throw new Error('A non-empty suffix is required to reserve a name');
  let name = base;
  while (names.has(name)) name += suffix;
  names.add(name);
  return name;
}
