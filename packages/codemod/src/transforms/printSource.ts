import j from 'jscodeshift';
import type { Collection, SourceLocation } from 'jscodeshift';

const lineBreak = /\r\n|[\n\r\u2028\u2029]/g;

// Recast attaches the original Lines object to the locations of parsed nodes.
type RecastLocation = SourceLocation & {
  lines: {
    sliceString(
      start: SourceLocation['start'],
      end: SourceLocation['end'],
      options: { lineTerminator: string },
    ): string;
  };
};

export function printSource(root: Collection, source: string): string {
  const endings = source.match(lineBreak) ?? [];
  const lineTerminator = endings[0] ?? '\n';
  const options = { quote: 'single', lineTerminator } as const;
  const printed = root.toSource(options);
  if (endings.every((ending) => ending === lineTerminator)) {
    return printed;
  }
  if (printed === source.replace(lineBreak, lineTerminator)) {
    return source;
  }

  // In mixed files, Recast's single output terminator would also rewrite data
  // inside literals. Keep those original tokens opaque to the printer.
  let prefix = '~fast_check_literal_';
  while (source.includes(prefix) || printed.includes(prefix)) prefix += '_';
  const tokens: string[] = [];
  const restore: (() => void)[] = [];
  const sourceLines = root.get().node.loc.lines;
  try {
    root.find(j.Node).forEach(({ node }) => {
      if (!j.StringLiteral.check(node) && !j.JSXText.check(node) && !j.TemplateElement.check(node)) {
        return;
      }
      const loc = node.loc as RecastLocation | null;
      if (!loc || loc.lines !== sourceLines || loc.start.line === loc.end.line) {
        return;
      }
      const breaks = endings.slice(loc.start.line - 1, loc.end.line - 1);
      if (breaks.every((ending) => ending === lineTerminator)) {
        return;
      }

      if (!('original' in node) || !j.types.astNodesAreEquivalent(node, node.original)) {
        return;
      }

      const raw = loc.lines.sliceString(loc.start, loc.end, { lineTerminator: '\n' });
      let index = 0;
      const marker = prefix + tokens.length + '~';
      tokens.push(raw.replace(/\n/g, () => breaks[index++]));
      if (j.TemplateElement.check(node)) {
        const value = node.value;
        restore.push(() => {
          node.value = value;
        });
        node.value = { raw: marker, cooked: marker };
      } else {
        const value = node.value;
        restore.push(() => {
          node.value = value;
        });
        node.value = marker;
      }
    });
    if (!tokens.length) {
      return printed;
    }
    const markers = new RegExp(`(["']?)${prefix}(\\d+)~\\1`, 'g');
    return root
      .toSource(options)
      .replace(markers, (_match: string, _quote: string, index: string) => tokens[Number(index)]);
  } finally {
    for (const reset of restore) reset();
  }
}
