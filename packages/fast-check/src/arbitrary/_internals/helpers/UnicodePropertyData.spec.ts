import { describe, it, expect } from 'vitest';
import { resolveUnicodeProperty } from './UnicodePropertyData.js';

describe('resolveUnicodeProperty', () => {
  it.each`
    propertySpec                  | key                    | value       | strings
    ${'Letter'}                   | ${'General_Category'}  | ${'Letter'} | ${false}
    ${'L'}                        | ${'General_Category'}  | ${'L'}      | ${false}
    ${'Alphabetic'}               | ${'Alphabetic'}        | ${null}     | ${false}
    ${'Alpha'}                    | ${'Alpha'}             | ${null}     | ${false}
    ${'Emoji'}                    | ${'Emoji'}             | ${null}     | ${false}
    ${'General_Category=Letter'}  | ${'General_Category'}  | ${'Letter'} | ${false}
    ${'gc=L'}                     | ${'gc'}                | ${'L'}      | ${false}
    ${'Script=Latin'}             | ${'Script'}            | ${'Latin'}  | ${false}
    ${'sc=Latn'}                  | ${'sc'}                | ${'Latn'}   | ${false}
    ${'Script_Extensions=Thaana'} | ${'Script_Extensions'} | ${'Thaana'} | ${false}
    ${'scx=Thaa'}                 | ${'scx'}               | ${'Thaa'}   | ${false}
    ${'RGI_Emoji'}                | ${'RGI_Emoji'}         | ${null}     | ${true}
  `('should resolve $propertySpec', ({ propertySpec, key, value, strings }) => {
    // Arrange / Act
    const resolved = resolveUnicodeProperty(propertySpec, false);
    const resolvedNegative = resolveUnicodeProperty(propertySpec, true);

    // Assert
    expect(resolved).toEqual({ type: 'CharacterSet', kind: 'property', strings, key, value, negate: false });
    expect(resolvedNegative).toEqual({ type: 'CharacterSet', kind: 'property', strings, key, value, negate: true });
  });

  it.each`
    propertySpec
    ${'Script=Vithkuqi'}
    ${'sc=Kawi'}
    ${'scx=Nag_Mundari'}
  `('should accept $propertySpec, unknown to regexp-tree but supported by the JS engine', ({ propertySpec }) => {
    // Arrange
    const equalIndex = propertySpec.indexOf('=');

    // Act
    const resolved = resolveUnicodeProperty(propertySpec, false);

    // Assert
    expect(resolved).toEqual({
      type: 'CharacterSet',
      kind: 'property',
      strings: false,
      key: propertySpec.substring(0, equalIndex),
      value: propertySpec.substring(equalIndex + 1),
      negate: false,
    });
  });

  it.each`
    propertySpec
    ${'Unknown'}
    ${'letter'}
    ${'Script=Letter'}
    ${'Unknown=Latin'}
    ${'Alpha=Alpha'}
  `('should reject $propertySpec', ({ propertySpec }) => {
    // Arrange / Act / Assert
    expect(() => resolveUnicodeProperty(propertySpec, false)).toThrowError(`Invalid Unicode property: ${propertySpec}`);
  });
});
