import jscodeshift from 'jscodeshift';
import { describe, expect, it } from 'vitest';
import { printSource } from './printSource.js';

const j = jscodeshift.withParser('tsx');

describe('printSource', () => {
  it('should return the original bytes when an unchanged file has mixed line endings', () => {
    const source = 'first();\r\nsecond();\n';
    expect(printSource(j(source), source)).toBe(source);
  });

  it('should preserve line breaks inside literals when printing an edit in a mixed file', () => {
    const literals = ['`first\nsecond`', "'first\\\nsecond'", '<p>first\nsecond</p>'];
    const source = ['before();', ...literals.map((literal) => `read(${literal});`), ''].join('\r\n');
    const root = j(source);
    root.find(j.Identifier, { name: 'before' }).get().replace(j.identifier('after'));
    const expected = source.replace('before', 'after');

    expect(printSource(root, source)).toBe(expected);
    // Printing the same tree again also checks that all literal nodes were restored.
    expect(printSource(root, source)).toBe(expected);
  });
});
