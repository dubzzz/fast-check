import { describe, it, expect } from 'vitest';
import { tokenizeRegex } from './TokenizeRegex.js';
import { RegexesOfInterest } from './__test-helpers__/RegexesOfInterest.js';
import { tokenizeRegexWithRegexpp } from './__test-helpers__/TokenizeRegexWithRegexpp.js';

describe('tokenizeRegex', () => {
  describe('non-unicode regex', () => {
    it.each(
      RegexesOfInterest.filter(
        (i) => !i.regex.flags.includes('u') && !i.regex.flags.includes('v') && !i.skipAstComparison,
      ),
    )('should properly tokenize the regex $regex', ({ regex }) => {
      const tokenized = tokenizeRegex(regex);
      expect(tokenized).toEqual(tokenizeRegexWithRegexpp(regex));
    });
  });

  describe('unicode regex', () => {
    it.each(
      RegexesOfInterest.filter((i) => !i.invalidInUnicodeMode && !i.regex.flags.includes('v') && !i.skipAstComparison),
    )('should properly tokenize the regex $regex in unicode mode', ({ regex }) => {
      const unicodeRegex = new RegExp(regex, 'u');
      const tokenized = tokenizeRegex(unicodeRegex);
      expect(tokenized).toEqual(tokenizeRegexWithRegexpp(unicodeRegex));
    });
  });

  describe('unicode sets regex', () => {
    it.each(
      RegexesOfInterest.filter((i) => !i.invalidInUnicodeMode && !i.invalidInUnicodeSetsMode && !i.skipAstComparison),
    )('should properly tokenize the regex $regex in unicode sets mode', ({ regex }) => {
      const unicodeSetsRegex = new RegExp(regex, 'v');
      const tokenized = tokenizeRegex(unicodeSetsRegex);
      expect(tokenized).toEqual(tokenizeRegexWithRegexpp(unicodeSetsRegex));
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
      const restore = (value: unknown): unknown => {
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
        if (Array.isArray(value)) {
          return value.map(restore);
        }
        if (value !== null && typeof value === 'object') {
          return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, restore(item)]));
        }
        return value;
      };
      const tokenizedRevampedUpdated = restore(tokenizedRevamped);
      expect(tokenizedRevampedUpdated).toEqual(tokenized);
    });
  });

  it.each([
    { regex: /(?=a)/, error: /lookahead/ },
    { regex: /(?!a)/, error: /lookahead/ },
    { regex: /(?<=a>b)/, error: /lookbehind/ }, // not a group named "=a"
    { regex: /(?<!a>b)/, error: /lookbehind/ }, // not a group named "!a"
    { regex: /\b/, error: /\\b/ },
    { regex: /\B/, error: /\\B/ },
  ])('should reject the unsupported $regex', ({ regex, error }) => {
    expect(() => tokenizeRegex(regex)).toThrowError(error);
  });
});
