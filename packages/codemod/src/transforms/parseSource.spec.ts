import { describe, expect, it } from 'vitest';
import { findBinding } from './fastCheck.js';
import { j, findCall } from './__test-helpers__/ast.js';
import { parseSource } from './parseSource.js';
import { printSource } from './printSource.js';

describe.each(['\n', '\r\n'])('parseSource with %j endings', (eol) => {
  it.each([
    ['inside', 'value', 2],
    ['outside', 'value', 1],
    ['outside', 'recovered', 3],
  ] as const)('should bind %s use of %s to the declaration on line %i', (callee, name, line) => {
    // Arrange
    const source = catchSource(eol);

    // Act
    const root = parseSource(j, source);
    const binding = findBinding(j, findCall(root, callee), name);
    const declarationLine = binding?.node.loc?.start.line;

    // Assert
    expect(declarationLine).toBe(line);
  });

  it('should restore catch parameters without changing the source bytes', () => {
    // Arrange
    const source = catchSource(eol);

    // Act
    const root = parseSource(j, source);
    const printed = printSource(root, source);

    // Assert
    expect(printed).toBe(source);
  });
});

// Helpers
function catchSource(eol: string): string {
  return [
    'const value = outer;',
    'try {} catch ({ message: value }) {',
    '  try {} catch { var recovered = value; inside(value); }',
    '}',
    'outside(value, recovered);',
  ].join(eol);
}
