export type ResolvedUnicodeProperty = {
  type: 'CharacterSet';
  kind: 'property';
  key: string; // General_Category for the shorthand form \p{Value}
  value: string | null; // null for binary properties and properties of strings
  negate: boolean; // true for \P{...}
  strings: boolean; // true for properties of strings, such as RGI_Emoji
};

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
 * Resolve a Unicode property escape specification into a structured token, shaped as regexpp does.
 *
 * @param propertySpec - The content between \p\{ and \}, e.g. "Letter", "Script=Latin", "Emoji"
 * @param negate - true for \P\{\}, false for \p\{\}
 */
export function resolveUnicodeProperty(propertySpec: string, negate: boolean): ResolvedUnicodeProperty {
  if (!isSupportedUnicodeProperty(propertySpec) && !supportedPropertiesOfStrings.includes(propertySpec)) {
    throw new Error(`Invalid Unicode property: ${propertySpec}`);
  }
  const equalIndex = propertySpec.indexOf('=');
  if (equalIndex !== -1) {
    // Explicit form: \p{Name=Value}
    const key = propertySpec.substring(0, equalIndex);
    const value = propertySpec.substring(equalIndex + 1);
    return { type: 'CharacterSet', kind: 'property', key, value, negate, strings: false };
  }
  if (isSupportedUnicodeProperty(`General_Category=${propertySpec}`)) {
    // Shorthand form: \p{Value} for a value of General_Category
    return {
      type: 'CharacterSet',
      kind: 'property',
      key: 'General_Category',
      value: propertySpec,
      negate,
      strings: false,
    };
  }
  // Binary form: \p{Name}, or property of strings
  const strings = supportedPropertiesOfStrings.includes(propertySpec);
  return { type: 'CharacterSet', kind: 'property', key: propertySpec, value: null, negate, strings };
}
