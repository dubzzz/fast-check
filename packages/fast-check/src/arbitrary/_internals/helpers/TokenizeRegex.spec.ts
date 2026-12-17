import { describe, it, expect } from 'vitest';
import { parse } from 'regexp-tree';
import { tokenizeRegex } from './TokenizeRegex.js';
import { RegexesOfInterest } from './__test-helpers__/RegexesOfInterest.js';

describe('tokenizeRegex', () => {
  describe('non-unicode regex', () => {
    it.each(
      RegexesOfInterest.filter(
        (i) => !i.regex.flags.includes('u') && !i.regex.flags.includes('v') && !i.skipAstComparison,
      ),
    )('should properly tokenize the regex $regex', ({ regex }) => {
      const tokenized = tokenizeRegex(regex);
      expect(tokenized).toEqual(parse(regex).body);
    });
  });

  describe('unicode regex', () => {
    it.each(
      RegexesOfInterest.filter((i) => !i.invalidInUnicodeMode && !i.regex.flags.includes('v') && !i.skipAstComparison),
    )('should properly tokenize the regex $regex in unicode mode', ({ regex }) => {
      const unicodeRegex = new RegExp(regex, 'u');
      const tokenized = tokenizeRegex(unicodeRegex);
      expect(tokenized).toEqual(withoutCanonicalUnicodeProperties(parse(unicodeRegex).body));
    });
  });

  describe('unicode sets regex', () => {
    it.each(
      RegexesOfInterest.filter(
        (i) =>
          !i.invalidInUnicodeMode &&
          !i.invalidInUnicodeSetsMode &&
          !i.regex.flags.includes('v') &&
          !i.skipAstComparison,
      ),
    )('should properly tokenize the regex $regex in unicode sets mode', ({ regex }) => {
      const unicodeSetsRegex = new RegExp(regex, 'v');
      const tokenized = tokenizeRegex(unicodeSetsRegex);
      // regexp-tree does not support the /v flag, but on the syntax shared with /u both flags share the same AST
      expect(tokenized).toEqual(withoutCanonicalUnicodeProperties(parse(new RegExp(regex, 'u')).body));
    });

    it.each`
      regex
      ${/[[a-z]]/v}
      ${/[^[a-z]]/v}
      ${/[\p{L}--[a-z]]/v}
      ${/[\w--\d]/v}
      ${/[\p{L}&&\p{Lu}]/v}
      ${/[\q{abc}]/v}
      ${/[a\q{bc|d}]/v}
      ${/(a|[\w--\d])+/v}
    `('should reject the syntax specific to unicode sets mode in $regex', ({ regex }) => {
      expect(() => tokenizeRegex(regex)).toThrowError(/unicode sets/);
    });

    it.each`
      regex
      ${/🐱/u}
      ${/🐱+/u}
      ${/[🐱🐴]/u}
      ${/[🐱-🐴]/u}
      ${/[a-🐱b-🐴]/u}
    `('should consider code-point as any other character when parsing $regex', ({ regex }) => {
      const catReplacement = '\ufff0';
      const horseReplacement = '\ufff4';
      const revampedRegex = new RegExp(
        regex.source.replace(/🐱/g, catReplacement).replace(/🐴/g, horseReplacement),
        regex.flag,
      );
      const tokenized = tokenizeRegex(regex);
      const tokenizedRevamped = tokenizeRegex(revampedRegex);
      const tokenizedRevampedUpdated = JSON.parse(
        JSON.stringify(tokenizedRevamped, (key, value) => {
          if (value === catReplacement) {
            return '🐱';
          }
          if (value === catReplacement.codePointAt(0)) {
            return '🐱'.codePointAt(0);
          }
          if (value === horseReplacement) {
            return '🐴';
          }
          if (value === horseReplacement.codePointAt(0)) {
            return '🐴'.codePointAt(0);
          }
          return value;
        }),
      );
      expect(tokenizedRevampedUpdated).toEqual(tokenized);
    });
  });
});

// Helpers

/**
 * Drop the canonical names and values of Unicode properties from a regexp-tree AST.
 * Our tokenizer leaves aliases unresolved: the JS engine already resolves them for us.
 */
function withoutCanonicalUnicodeProperties(node: unknown): unknown {
  if (Array.isArray(node)) {
    return node.map(withoutCanonicalUnicodeProperties);
  }
  if (node === null || typeof node !== 'object') {
    return node;
  }
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node)) {
    if (key !== 'canonicalName' && key !== 'canonicalValue') {
      cleaned[key] = withoutCanonicalUnicodeProperties(value);
    }
  }
  return cleaned;
}
