import { describe, expect, it } from 'vitest';
import { findBinding } from './fastCheck.js';
import { j, findCall } from './__test-helpers__/ast.js';
import { parseSource } from './parseSource.js';
import { printSource } from './printSource.js';

describe.each(['\n', '\r\n'])('parseSource with %j endings', (eol) => {
  it.each([
    // inside() runs in a catch nested in the one whose parameter declares value on line 2
    { callee: 'inside', name: 'value', line: 2 },
    // outside() runs after both catches, where value is the const of line 1
    { callee: 'outside', name: 'value', line: 1 },
    // A var declared in a catch block belongs to the enclosing scope, so outside() sees the one of line 3
    { callee: 'outside', name: 'recovered', line: 3 },
  ] as const)('should bind $name used in $callee() to the declaration on line $line', ({ callee, name, line }) => {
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
    'const value = outer;', // line 1
    'try {} catch ({ message: value }) {', // line 2
    '  try {} catch { var recovered = value; inside(value); }', // line 3
    '}', // line 4
    'outside(value, recovered);', // line 5
  ].join(eol);
}
