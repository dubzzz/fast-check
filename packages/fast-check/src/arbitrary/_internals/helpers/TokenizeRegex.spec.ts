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
      source
      ${'[[a-z]]'}
      ${'[^[a-z]]'}
      ${'[\\p{L}--[a-z]]'}
      ${'[\\w--\\d]'}
      ${'[\\p{L}&&\\p{Lu}]'}
      ${'[[[a-z]--[a-c]]&&[b-e]]'}
    `(
      'should tokenize the class $source relying on the syntax specific to unicode sets mode as a whole',
      ({ source }) => {
        const tokenized = tokenizeRegex(new RegExp(`${source}a`, 'v'));
        expect(tokenized).toEqual({
          type: 'Alternative',
          expressions: [
            { type: 'CharacterClass', expressions: [], unicodeSetsSource: source },
            { type: 'Char', kind: 'simple', symbol: 'a', value: 'a', codePoint: 97 },
          ],
        });
      },
    );

    it.each`
      regex
      ${/[[a-z]--\q{ab}]/v}
      ${/[[\q{ab}]]/v}
    `('should reject the syntax specific to unicode sets mode in $regex', ({ regex }) => {
      expect(() => tokenizeRegex(regex)).toThrowError(/unicode sets/);
    });

    it('should keep the string literals \\q{...} as a node of their class', () => {
      const char = (symbol: string) => ({
        type: 'Char',
        kind: 'simple',
        symbol,
        value: symbol,
        codePoint: symbol.codePointAt(0),
      });
      expect(tokenizeRegex(/[a\q{xy|z|}]/v)).toEqual({
        type: 'CharacterClass',
        expressions: [
          char('a'),
          {
            type: 'ClassStringDisjunction',
            alternatives: [
              { type: 'Alternative', expressions: [char('x'), char('y')] },
              { type: 'Alternative', expressions: [char('z')] },
              { type: 'Alternative', expressions: [] },
            ],
          },
        ],
      });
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
