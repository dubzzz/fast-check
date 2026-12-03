import { describe, expect, it } from 'vitest';
import { j } from './__test-helpers__/ast.js';
import { isConstIdentifierDeclarator } from './ast.js';

describe('isConstIdentifierDeclarator', () => {
  it.each([
    { source: 'const value = 1;', expected: true },
    { source: 'const { value } = object;', expected: false },
    { source: 'const [value] = array;', expected: false },
    { source: 'let value = 1;', expected: false },
    { source: 'var value = 1;', expected: false },
    { source: 'function value() {}', expected: false },
  ])('should tell whether $source declares value with a const and no destructuring', ({ source, expected }) => {
    // Arrange
    const declaration = j(source).find(j.Identifier, { name: 'value' }).paths()[0].parent;

    // Act
    const accepted = isConstIdentifierDeclarator(j, declaration);

    // Assert
    expect(accepted).toBe(expected);
  });

  it('should reject a missing path', () => {
    // Arrange / Act
    const accepted = isConstIdentifierDeclarator(j, undefined);

    // Assert
    expect(accepted).toBe(false);
  });
});
