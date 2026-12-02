import jscodeshift from 'jscodeshift';
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { printSource } from './printSource.js';

const j = jscodeshift.withParser('tsx');

describe('printSource', () => {
  it('should return the original bytes when an unchanged file has mixed line endings', () => {
    // Arrange
    const source = 'first();\r\nsecond();\n';
    const root = j(source);

    // Act
    const printed = printSource(root, source);

    // Assert
    expect(printed).toBe(source);
  });

  it('should preserve unchanged source bytes for arbitrary mixes of line endings', async () => {
    await fc.assert(
      fc.property(fc.array(fc.constantFrom('\n', '\r\n'), { minLength: 1, maxLength: 30 }), (endings) => {
        // Arrange
        const source = endings.map((eol, index) => `call${index}();${eol}`).join('');
        const root = j(source);

        // Act
        const printed = printSource(root, source);

        // Assert
        expect(printed).toBe(source);
      }),
    );
  });

  it.each(['`first\nsecond`', "'first\\\nsecond'", '<p>first\nsecond</p>'])(
    'should preserve line breaks inside %s when printing an edit in a mixed file',
    (literal) => {
      // Arrange
      const source = ['before();', `read(${literal});`, ''].join('\r\n');
      const root = j(source);
      root.find(j.Identifier, { name: 'before' }).get().replace(j.identifier('after'));
      const expected = source.replace('before', 'after');

      // Act
      const printed = printSource(root, source);
      const reprinted = printSource(root, source);

      // Assert
      expect(printed).toBe(expected);
      // Printing the same tree again also checks that all literal nodes were restored.
      expect(reprinted).toBe(expected);
    },
  );
});
