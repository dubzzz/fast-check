import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { parseRegExpLiteral } from '@eslint-community/regexpp';
import { tokenizeRegex } from './TokenizeRegex.js';
import { RegexesOfInterest } from './__test-helpers__/RegexesOfInterest.js';

describe('tokenizeRegex', () => {
  describe('non-unicode regex', () => {
    it.each(RegexesOfInterest.filter((i) => !i.regex.flags.includes('u') && !i.regex.flags.includes('v')))(
      'should tokenize the regex $regex as regexpp does',
      ({ regex }) => {
        expect(tokenizeRegex(regex)).toEqual(parseWithRegexpp(regex));
      },
    );
  });

  describe('unicode regex', () => {
    it.each(RegexesOfInterest.filter((i) => !i.invalidInUnicodeMode && !i.regex.flags.includes('v')))(
      'should tokenize the regex $regex in unicode mode as regexpp does',
      ({ regex }) => {
        const unicodeRegex = new RegExp(regex, 'u');
        expect(tokenizeRegex(unicodeRegex)).toEqual(parseWithRegexpp(unicodeRegex));
      },
    );
  });

  describe('unicode sets regex', () => {
    it.each(RegexesOfInterest.filter((i) => !i.invalidInUnicodeMode && !i.invalidInUnicodeSetsMode))(
      'should tokenize the regex $regex in unicode sets mode as regexpp does',
      ({ regex }) => {
        const unicodeSetsRegex = new RegExp(regex, 'v');
        expect(tokenizeRegex(unicodeSetsRegex)).toEqual(parseWithRegexpp(unicodeSetsRegex));
      },
    );
  });

  it('should tokenize any regex as regexpp does', () => {
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom(...regexChunks)).map((chunks) => chunks.join('')),
        fc.constantFrom('', 'u', 'v'),
        (source, flags) => {
          let regex: RegExp;
          try {
            regex = new RegExp(source, flags);
          } catch {
            fc.pre(false);
            return;
          }
          expect(tokenizeRegex(regex)).toEqual(parseWithRegexpp(regex));
        },
      ),
      { numRuns: 10_000 },
    );
  });

  it.each`
    regex
    ${/🐱/u}
    ${/🐱+/u}
    ${/[🐱🐴]/u}
    ${/[🐱-🐴]/u}
    ${/[a-🐱b-🐴]/u}
  `('should consider code-point as any other character when parsing $regex', ({ regex }) => {
    expect(tokenizeRegex(regex)).toEqual(parseWithRegexpp(regex));
  });
});

// Helpers

/**
 * Parse the regex with regexpp, dropping the metadata tokenizeRegex does not produce:
 * position of the nodes in the source (start, end, raw) and links between nodes (parent, resolved, references)
 */
function parseWithRegexpp(regex: RegExp): unknown {
  const metadataKeys = ['start', 'end', 'raw', 'parent', 'resolved', 'references'];
  const dropMetadata = (value: unknown): unknown => {
    if (Array.isArray(value)) {
      return value.map(dropMetadata);
    }
    if (typeof value !== 'object' || value === null) {
      return value;
    }
    const entries = Object.entries(value).filter(([key]) => !metadataKeys.includes(key));
    return Object.fromEntries(entries.map(([key, child]) => [key, dropMetadata(child)]));
  };
  return dropMetadata(parseRegExpLiteral(regex).pattern);
}

// Building blocks of regexes, valid or not, specific to some modes or not
const regexChunks = [
  ...'ab0189_-^$.|()[]{},*+?\\/cxukpPqdDwWsSbBnrtvf<>=!:&'.split(''),
  ...'🐱 \uD83D \uDC31 {0} {1} {2,} {1,3} {,2} [^ -- && \\q{ \\q{a|bc|} \\b \\-'.split(' '),
  ...'(?: (?= (?! (?<= (?<! (?<n> (?<m> \\k<n> \\k<m> (?<\\u0061> \\k<a>'.split(' '),
  ...'\\p{L} \\P{Lu} \\p{Letter} \\p{sc=Latin} \\p{Script_Extensions=Greek} \\p{ASCII} \\p{RGI_Emoji}'.split(' '),
  ...'\\0 \\1 \\2 \\8 \\12 \\101 \\377 \\400 \\c \\cJ \\c1 \\c_'.split(' '),
  ...'\\x41 \\x4 \\u0041 \\u004 \\u{1F431} \\u{41} \\uD83D \\uDC31 \\uD83D\\uDC31'.split(' '),
];
