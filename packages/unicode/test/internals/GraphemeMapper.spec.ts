import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { graphemeMapper, graphemeUnmapperFor } from '../../src/internals/GraphemeMapper.js';
import { getUnicodeTables } from '../../src/internals/UnicodeTables.js';
import { unicode } from '../../src/main.js';

const graphemeUnmapper = graphemeUnmapperFor(getUnicodeTables());

describe('graphemeMapper', () => {
  it('should put all the code points of the structure one after the other', () => {
    expect(graphemeMapper(['a', [['b', 'c'], 'd'], [], ['e']])).toBe('abcde');
  });

  it('should leave already built graphemes unchanged', () => {
    expect(graphemeMapper('\r\n')).toBe('\r\n');
  });
});

describe('graphemeUnmapperFor', () => {
  it.each`
    name                                         | grapheme                                         | expected
    ${'a letter'}                                | ${'a'}                                           | ${['a', []]}
    ${'a letter with marks'}                     | ${'e\u{301}\u{302}'}                             | ${['e', ['\u{301}', '\u{302}']]}
    ${'an emoji'}                                | ${'\u{1f600}'}                                   | ${['\u{1f600}', [], []]}
    ${'an emoji with marks'}                     | ${'\u{1f44d}\u{1f3fd}\u{fe0f}'}                  | ${['\u{1f44d}', [], ['\u{1f3fd}', '\u{fe0f}']]}
    ${'emojis joined together'}                  | ${'\u{1f468}\u{200d}\u{1f469}'}                  | ${['\u{1f468}', [[[], '\u{200d}', '\u{1f469}']], []]}
    ${'emojis with marks joined together'}       | ${'\u{1f469}\u{1f3fd}\u{200d}\u{1f680}\u{fe0f}'} | ${['\u{1f469}', [[['\u{1f3fd}'], '\u{200d}', '\u{1f680}']], ['\u{fe0f}']]}
    ${'a conjunct'}                              | ${'\u{915}\u{94d}\u{937}'}                       | ${['\u{915}', [[[], '\u{94d}', [], '\u{937}']], []]}
    ${'a conjunct with marks'}                   | ${'\u{915}\u{93c}\u{94d}\u{200d}\u{937}\u{93f}'} | ${['\u{915}', [[['\u{93c}'], '\u{94d}', ['\u{200d}'], '\u{937}']], ['\u{93f}']]}
    ${'a conjunct with two linkers in a row'}    | ${'\u{915}\u{94d}\u{94d}\u{937}'}                | ${['\u{915}', [[[], '\u{94d}', ['\u{94d}'], '\u{937}']], []]}
    ${'a flag'}                                  | ${'\u{1f1eb}\u{1f1f7}'}                          | ${['\u{1f1eb}', '\u{1f1f7}', []]}
    ${'a flag with a mark'}                      | ${'\u{1f1eb}\u{1f1f7}\u{301}'}                   | ${['\u{1f1eb}', '\u{1f1f7}', ['\u{301}']]}
    ${'a regional indicator with a mark'}        | ${'\u{1f1eb}\u{301}'}                            | ${['\u{1f1eb}', ['\u{301}']]}
    ${'a syllable'}                              | ${'\u{d55c}'}                                    | ${[[], '\u{d55c}', [], []]}
    ${'a syllable surrounded by jamos'}          | ${'\u{1112}\u{d55c}\u{11ab}\u{301}'}             | ${[['\u{1112}'], '\u{d55c}', ['\u{11ab}'], ['\u{301}']]}
    ${'a syllable without trailing consonant'}   | ${'\u{ac00}\u{1161}\u{11ab}'}                    | ${[[], '\u{ac00}', ['\u{1161}'], ['\u{11ab}'], []]}
    ${'a syllable made of jamos'}                | ${'\u{1112}\u{1161}\u{11ab}'}                    | ${[['\u{1112}'], ['\u{1161}'], ['\u{11ab}'], []]}
    ${'leading jamos with a mark'}               | ${'\u{1112}\u{1112}\u{301}'}                     | ${[['\u{1112}', '\u{1112}'], ['\u{301}']]}
    ${'a control'}                               | ${'\n'}                                          | ${'\n'}
    ${'a carriage return followed by line feed'} | ${'\r\n'}                                        | ${'\r\n'}
    ${'a prepended letter'}                      | ${'\u{600}\u{600}a\u{301}'}                      | ${[['\u{600}', '\u{600}'], ['a', ['\u{301}']]]}
    ${'a prepended flag'}                        | ${'\u{600}\u{1f1eb}\u{1f1f7}'}                   | ${[['\u{600}'], ['\u{1f1eb}', '\u{1f1f7}', []]]}
    ${'prepended marks'}                         | ${'\u{600}\u{301}\u{302}'}                       | ${[['\u{600}'], ['\u{301}', '\u{302}']]}
    ${'prepended vowel jamos'}                   | ${'\u{600}\u{1161}\u{11ab}'}                     | ${[['\u{600}'], [['\u{1161}'], ['\u{11ab}'], []]]}
    ${'prepended trailing jamos'}                | ${'\u{600}\u{11ab}\u{301}'}                      | ${[['\u{600}'], [['\u{11ab}'], ['\u{301}']]]}
  `('should extract the structure of $name', ({ grapheme, expected }) => {
    expect(graphemeUnmapper(grapheme)).toEqual(expected);
  });

  it('should not validate everything on its own as it is the role of the arbitraries', () => {
    // Consonant followed by a linker: not complete as it would absorb the next consonant
    expect(graphemeUnmapper('\u{915}\u{94d}')).toEqual(['\u{915}', [], ['\u{94d}']]);
    expect(unicode().canShrinkWithoutContext('\u{915}\u{94d}')).toBe(false);
  });

  it.each`
    name                                      | value
    ${'an empty string'}                      | ${''}
    ${'two letters'}                          | ${'ab'}
    ${'a letter followed by a control'}       | ${'a\n'}
    ${'a control followed by a mark'}         | ${'\n\u{301}'}
    ${'a mark without prepend'}               | ${'\u{301}'}
    ${'a vowel jamo without prepend'}         | ${'\u{1161}'}
    ${'a trailing jamo without prepend'}      | ${'\u{11ab}'}
    ${'leading jamos alone'}                  | ${'\u{1112}\u{1112}'}
    ${'a leading jamo before a trailing one'} | ${'\u{1112}\u{11ab}'}
    ${'a prepend alone'}                      | ${'\u{600}'}
    ${'emojis not joined together'}           | ${'\u{1f468}\u{1f469}'}
    ${'emojis only separated by a mark'}      | ${'\u{1f468}\u{fe0f}\u{1f469}'}
    ${'consonants not linked together'}       | ${'\u{915}\u{937}'}
    ${'consonants only separated by a mark'}  | ${'\u{915}\u{301}\u{937}'}
    ${'three regional indicators'}            | ${'\u{1f1eb}\u{1f1f7}\u{1f1eb}'}
    ${'a carriage return'}                    | ${'\r'}
    ${'a code point we do not support'}       | ${'\u{378}'}
    ${'half a surrogate pair'}                | ${'\u{1f600}'.substring(0, 1)}
    ${'a number'}                             | ${1}
  `('should reject $name', ({ value }) => {
    expect(() => graphemeUnmapper(value)).toThrow();
  });

  it('should be the inverse of the mapper for any produced grapheme', async () => {
    await fc.assert(
      fc.property(unicode(), (grapheme) => {
        expect(graphemeMapper(graphemeUnmapper(grapheme))).toBe(grapheme);
      }),
    );
  });
});
