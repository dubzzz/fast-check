import type { Collection } from 'jscodeshift';

export function printSource(root: Collection, source: string): string {
  const lineTerminator = source.match(/\r\n?|\n/)?.[0] ?? '\n';
  return root.toSource({ quote: 'single', lineTerminator });
}
