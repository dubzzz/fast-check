import { describe, it, expect } from 'vitest';
import { resolveUnicodeProperty } from './UnicodePropertyData.js';

describe('resolveUnicodeProperty', () => {
  it.each`
    propertySpec                  | name                   | value           | shorthand | binary
    ${'Letter'}                   | ${'General_Category'}  | ${'Letter'}     | ${true}   | ${false}
    ${'L'}                        | ${'General_Category'}  | ${'L'}          | ${true}   | ${false}
    ${'Alphabetic'}               | ${'Alphabetic'}        | ${'Alphabetic'} | ${false}  | ${true}
    ${'Alpha'}                    | ${'Alpha'}             | ${'Alpha'}      | ${false}  | ${true}
    ${'Emoji'}                    | ${'Emoji'}             | ${'Emoji'}      | ${false}  | ${true}
    ${'General_Category=Letter'}  | ${'General_Category'}  | ${'Letter'}     | ${false}  | ${false}
    ${'gc=L'}                     | ${'gc'}                | ${'L'}          | ${false}  | ${false}
    ${'Script=Latin'}             | ${'Script'}            | ${'Latin'}      | ${false}  | ${false}
    ${'sc=Latn'}                  | ${'sc'}                | ${'Latn'}       | ${false}  | ${false}
    ${'Script_Extensions=Thaana'} | ${'Script_Extensions'} | ${'Thaana'}     | ${false}  | ${false}
    ${'scx=Thaa'}                 | ${'scx'}               | ${'Thaa'}       | ${false}  | ${false}
  `('should resolve $propertySpec', ({ propertySpec, name, value, shorthand, binary }) => {
    // Arrange / Act
    const resolved = resolveUnicodeProperty(propertySpec, false);
    const resolvedNegative = resolveUnicodeProperty(propertySpec, true);

    // Assert
    expect(resolved).toEqual({ type: 'UnicodeProperty', name, value, negative: false, shorthand, binary });
    expect(resolvedNegative).toEqual({ type: 'UnicodeProperty', name, value, negative: true, shorthand, binary });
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
      type: 'UnicodeProperty',
      name: propertySpec.substring(0, equalIndex),
      value: propertySpec.substring(equalIndex + 1),
      negative: false,
      shorthand: false,
      binary: false,
    });
  });

  it.each`
    propertySpec
    ${'Unknown'}
    ${'letter'}
    ${'Script=Letter'}
    ${'Unknown=Latin'}
    ${'Alpha=Alpha'}
    ${'RGI_Emoji'}
  `('should reject $propertySpec', ({ propertySpec }) => {
    // Arrange / Act / Assert
    expect(() => resolveUnicodeProperty(propertySpec, false)).toThrowError(`Invalid Unicode property: ${propertySpec}`);
  });
});
