import { describe, it, expect } from 'vitest';
import type { RegexToken } from './TokenizeRegex.js';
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
      RegexesOfInterest.filter(
        (i) =>
          !i.invalidInUnicodeMode && !i.invalidInUnicodeSetsMode && !i.skipAstComparison && !i.unmodeledByAstReference,
      ),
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
      source                        | strings
      ${'[[\\q{abc}]x]'}            | ${['abc']}
      ${'[[a-z]--\\q{ab}]'}         | ${[]}
      ${'[[\\q{ab|c}]--\\q{ab}]'}   | ${[]}
      ${'[[\\q{ab}][\\q{ab|c}]]'}   | ${['ab']}
      ${'[[\\q{ab|cd}x]--\\q{cd}]'} | ${['ab']}
    `(
      'should only keep the strings $strings the class $source relying on the syntax specific to unicode sets mode contains',
      ({ source, strings }) => {
        const tokenized = tokenizeRegex(new RegExp(source, 'v'));
        const branches: RegexToken[] = [
          { type: 'CharacterClass', expressions: [], unicodeSetsSource: source },
          ...strings.map((string: string) => tokenizeRegex(new RegExp(string, 'v'))),
        ];
        expect(tokenized).toEqual(branches.reduce((left, right) => ({ type: 'Disjunction', left, right })));
      },
    );

    // Each equivalent holds as a whole regex. Within a larger regex, it stands for (?:...):
    // /^[a-e\q{xy|z}]$/v is the same as /^(?:[a-ez]|xy)$/v, not as /^[a-ez]|xy$/v
    it.each`
      regex                         | equivalent
      ${/[\q{abc}]/v}               | ${/abc/v}
      ${/[a-z\q{xy|z}]/v}           | ${/[a-zz]|xy/v}
      ${/[a-e\q{xy|z}]/v}           | ${/[a-ez]|xy/v}
      ${/[\q{abc|x}--x]/v}          | ${/abc/v}
      ${/[[\q{abc|ab}]&&\q{ab}]/v}  | ${/ab/v}
      ${/[[\q{abc|xy|z}]--[a-z]]/v} | ${/abc|xy/v}
    `('should tokenize the string literals of $regex as $equivalent', ({ regex, equivalent }) => {
      expect(tokenizeRegex(regex)).toEqual(tokenizeRegex(equivalent));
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
