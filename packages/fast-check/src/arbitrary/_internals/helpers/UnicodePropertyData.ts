export type ResolvedUnicodeProperty = {
  type: 'UnicodeProperty';
  name: string;
  value: string;
  negative: boolean;
  shorthand: boolean;
  binary: boolean;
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
 * Resolve a Unicode property escape specification into a structured token
 * that matches the regexp-tree AST format (without canonical names and values).
 *
 * @param propertySpec - The content between \p\{ and \}, e.g. "Letter", "Script=Latin", "Emoji"
 * @param negative - true for \P\{\}, false for \p\{\}
 */
export function resolveUnicodeProperty(propertySpec: string, negative: boolean): ResolvedUnicodeProperty {
  if (!isSupportedUnicodeProperty(propertySpec) && !supportedPropertiesOfStrings.includes(propertySpec)) {
    throw new Error(`Invalid Unicode property: ${propertySpec}`);
  }

  const equalIndex = propertySpec.indexOf('=');
  if (equalIndex !== -1) {
    // Explicit form: \p{Name=Value}
    return {
      type: 'UnicodeProperty',
      name: propertySpec.substring(0, equalIndex),
      value: propertySpec.substring(equalIndex + 1),
      negative,
      shorthand: false,
      binary: false,
    };
  }

  if (isSupportedUnicodeProperty(`General_Category=${propertySpec}`)) {
    // Shorthand form: \p{Value} for a value of General_Category
    return {
      type: 'UnicodeProperty',
      name: 'General_Category',
      value: propertySpec,
      negative,
      shorthand: true,
      binary: false,
    };
  }

  // Binary form: \p{Name}
  return {
    type: 'UnicodeProperty',
    name: propertySpec,
    value: propertySpec,
    negative,
    shorthand: false,
    binary: true,
  };
}
