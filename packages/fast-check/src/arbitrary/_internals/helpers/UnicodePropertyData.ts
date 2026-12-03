/**
 * Token for a Unicode property escape, following the format of regexp-tree's AST.
 *
 * Contrary to regexp-tree, it does not resolve names and values into canonical ones:
 * aliases (eg.: `L` for `Letter`, `sc` for `Script`) are left to the JS engine, which already knows all of them.
 */
export type ResolvedUnicodeProperty = {
  type: 'UnicodeProperty';
  name: string;
  value: string;
  negative: boolean;
  shorthand: boolean;
  binary: boolean;
};

/**
 * Check whether the JS engine accepts `\p{propertySpec}` within a unicode regex
 */
function isSupportedUnicodeProperty(propertySpec: string): boolean {
  try {
    new RegExp(`\\p{${propertySpec}}`, 'u');
    return true;
  } catch {
    return false;
  }
}

/**
 * Resolve a Unicode property escape specification into a structured token
 * that matches the regexp-tree AST format (without canonical names and values).
 *
 * @param propertySpec - The content between \p\{ and \}, e.g. "Letter", "Script=Latin", "Emoji"
 * @param negative - true for \P\{\}, false for \p\{\}
 */
export function resolveUnicodeProperty(propertySpec: string, negative: boolean): ResolvedUnicodeProperty {
  if (!isSupportedUnicodeProperty(propertySpec)) {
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
