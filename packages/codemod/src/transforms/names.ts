import type { Collection, JSCodeshift } from 'jscodeshift';

export function identifierNames(j: JSCodeshift, root: Collection): Set<string> {
  return new Set(
    root
      .find(j.Identifier)
      .nodes()
      .map((node) => node.name),
  );
}

export function reserveName(names: Set<string>, base: string, suffix?: string): string {
  let name = base;
  for (let i = 2; names.has(name); ++i) name = suffix ? name + suffix : base + i;
  names.add(name);
  return name;
}
