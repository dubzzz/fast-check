import type { UnicodePropertyCharacterSet } from './RegexAst.js';

function isSupportedUnicodeProperty(propertySpec: string): boolean {
  try {
    new RegExp(`\\p{${propertySpec}}`, 'u');
    return true;
  } catch {
    return false;
  }
}

export const supportedPropertiesOfStrings: string[] = [
  'RGI_Emoji',
  'Basic_Emoji',
  'Emoji_Keycap_Sequence',
  'RGI_Emoji_Flag_Sequence',
  'RGI_Emoji_Modifier_Sequence',
  'RGI_Emoji_Tag_Sequence',
  'RGI_Emoji_ZWJ_Sequence',
];

/**
 * Resolve a Unicode property escape specification into a structured token,
 * the same as the one regexpp would build for it.
 *
 * @param propertySpec - The content between \p\{ and \}, e.g. "Letter", "Script=Latin", "Emoji"
 * @param negate - true for \P\{\}, false for \p\{\}
 */
export function resolveUnicodeProperty(propertySpec: string, negate: boolean): UnicodePropertyCharacterSet {
  const strings = supportedPropertiesOfStrings.includes(propertySpec);
  if (!strings && !isSupportedUnicodeProperty(propertySpec)) {
    throw new Error(`Invalid Unicode property: ${propertySpec}`);
  }
  const equalIndex = propertySpec.indexOf('=');
  if (equalIndex !== -1) {
    // Explicit form: \p{Name=Value}
    const key = propertySpec.substring(0, equalIndex);
    const value = propertySpec.substring(equalIndex + 1);
    return { type: 'CharacterSet', kind: 'property', strings: false, key, value, negate };
  }
  if (!strings && isSupportedUnicodeProperty(`General_Category=${propertySpec}`)) {
    // Shorthand form: \p{Value} for a value of General_Category
    return {
      type: 'CharacterSet',
      kind: 'property',
      strings: false,
      key: 'General_Category',
      value: propertySpec,
      negate,
    };
  }
  // Binary form: \p{Name}
  return { type: 'CharacterSet', kind: 'property', strings, key: propertySpec, value: null, negate };
}
