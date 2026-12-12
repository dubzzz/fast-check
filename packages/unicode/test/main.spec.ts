import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { unicode } from '../src/main.js';

const segmenter = new Intl.Segmenter();

function countGraphemes(value: string): number {
  return [...segmenter.segment(value)].length;
}

function codePointsOf(value: string): number[] {
  return Array.from(value, (codePoint) => codePoint.codePointAt(0)!);
}

/** Tell whether a is simpler than b: made of fewer code points or of smaller ones */
function isSimpler(a: string, b: string): boolean {
  const codePointsA = codePointsOf(a);
  const codePointsB = codePointsOf(b);
  if (codePointsA.length !== codePointsB.length) {
    return codePointsA.length < codePointsB.length;
  }
  const firstDifference = codePointsA.findIndex((codePoint, index) => codePoint !== codePointsB[index]);
  return firstDifference !== -1 && codePointsA[firstDifference] < codePointsB[firstDifference];
}

/** Shrink a grapheme coming without any context as much as possible, the same way the runner of fast-check would do it */
function shrinkWhile(grapheme: string, isFailing: (grapheme: string) => boolean): string {
  let current: { value: string; context: unknown } = { value: grapheme, context: undefined };
  for (;;) {
    const shrunk = unicode()
      .shrink(current.value, current.context)
      .find((candidate) => isFailing(candidate.value));
    if (shrunk === undefined) {
      return current.value;
    }
    current = shrunk;
  }
}

describe('unicode', () => {
  it('should only produce single graphemes', async () => {
    await fc.assert(
      fc.property(unicode(), (grapheme) => {
        expect(countGraphemes(grapheme)).toBe(1);
      }),
    );
  });

  it('should produce exactly N graphemes when used as unit of strings of exactly N units', async () => {
    await fc.assert(
      fc.property(
        fc
          .nat({ max: 20 })
          .chain((numUnits) =>
            fc.tuple(fc.constant(numUnits), fc.string({ unit: unicode(), minLength: numUnits, maxLength: numUnits })),
          ),
        ([numUnits, value]) => {
          expect(countGraphemes(value)).toBe(numUnits);
        },
      ),
    );
  });

  it('should produce graphemes staying unchanged when concatenated together', async () => {
    await fc.assert(
      fc.property(fc.array(unicode(), { minLength: 2 }), (graphemes) => {
        const segments = Array.from(segmenter.segment(graphemes.join('')), (data) => data.segment);
        expect(segments).toEqual(graphemes);
      }),
    );
  });

  it('should produce the same graphemes given the same seed', async () => {
    const graphemes1 = await fc.sample(unicode(), { seed: 42, numRuns: 1000 });
    const graphemes2 = await fc.sample(unicode(), { seed: 42, numRuns: 1000 });
    expect(graphemes1).toEqual(graphemes2);
  });

  it('should produce all kinds of graphemes', async () => {
    const graphemes = await fc.sample(unicode(), { numRuns: 20_000 });
    const numJoinedEmojis = (grapheme: string) => (grapheme.match(/\u200d\p{Extended_Pictographic}/gu) ?? []).length;
    const startsByPrepend = (grapheme: string) =>
      countGraphemes(String.fromCodePoint(codePointsOf(grapheme)[0]) + 'a') === 1;
    const kinds: Record<string, (grapheme: string) => boolean> = {
      'printable ascii': (grapheme) => /^[\x20-\x7e]$/.test(grapheme),
      'one code point not being ascii': (grapheme) => /^[^\0-\x7f]$/u.test(grapheme),
      'one code point outside of the basic multilingual plane': (grapheme) =>
        /^[\u{10000}-\u{10ffff}]$/u.test(grapheme),
      'letter with one mark': (grapheme) => /^\p{L}\p{M}$/u.test(grapheme),
      'letter with many marks': (grapheme) => /^\p{L}\p{M}{3,}$/u.test(grapheme),
      emoji: (grapheme) => /^\p{Extended_Pictographic}$/u.test(grapheme),
      'emoji with emoji presentation': (grapheme) => /^\p{Extended_Pictographic}\ufe0f$/u.test(grapheme),
      'emoji with skin tone': (grapheme) => /^\p{Extended_Pictographic}\p{Emoji_Modifier}$/u.test(grapheme),
      'two emojis joined together': (grapheme) => numJoinedEmojis(grapheme) === 1,
      'many emojis joined together': (grapheme) => numJoinedEmojis(grapheme) >= 3,
      flag: (grapheme) => /^\p{Regional_Indicator}{2}$/u.test(grapheme),
      'korean syllable': (grapheme) => /^[\uac00-\ud7a3]$/.test(grapheme),
      'korean syllable made of jamos': (grapheme) =>
        /^[\u1100-\u115f]+[\u1160-\u11a7]+[\u11a8-\u11ff]*$/.test(grapheme),
      'conjunct of consonants': (grapheme) =>
        /^\p{L}\p{M}*[\u094d\u09cd\u0acd\u0b4d\u0c4d\u0d4d]\p{M}*\p{L}/u.test(grapheme),
      'line feed': (grapheme) => grapheme === '\n',
      'carriage return and line feed': (grapheme) => grapheme === '\r\n',
      'format control': (grapheme) => /^\p{Cf}$/u.test(grapheme),
      'prepended grapheme': (grapheme) => startsByPrepend(grapheme),
    };
    for (const [kind, isOfKind] of Object.entries(kinds)) {
      expect(graphemes.some(isOfKind), `no ${kind} among the produced graphemes`).toBe(true);
    }
  });

  it.each`
    name                                               | grapheme
    ${'a letter'}                                      | ${'a'}
    ${'a letter with an accent'}                       | ${'e\u0301'}
    ${'a letter with many accents'}                    | ${'e\u0301\u0302\u0303\u0304\u0305'}
    ${'an accentuated letter'}                         | ${'\u00e9'}
    ${'an ideograph'}                                  | ${'\u6f22'}
    ${'a musical symbol'}                              | ${'\u{1d11e}'}
    ${'a private use code point'}                      | ${'\ue000'}
    ${'an arabic letter with marks'}                   | ${'\u0628\u064e\u0651'}
    ${'a thai consonant with a vowel and a tone mark'} | ${'\u0e01\u0e34\u0e49'}
    ${'an emoji'}                                      | ${'\u{1f600}'}
    ${'an emoji with emoji presentation'}              | ${'\u2764\ufe0f'}
    ${'an emoji with text presentation'}               | ${'\u2764\ufe0e'}
    ${'an emoji with a skin tone'}                     | ${'\u{1f44d}\u{1f3fd}'}
    ${'a family of emojis'}                            | ${'\u{1f468}\u200d\u{1f469}\u200d\u{1f467}\u200d\u{1f466}'}
    ${'emojis joined with skin tone and presentation'} | ${'\u{1f9d1}\u{1f3fd}\u200d\u2695\ufe0f'}
    ${'a keycap'}                                      | ${'1\ufe0f\u20e3'}
    ${'a flag'}                                        | ${'\u{1f1eb}\u{1f1f7}'}
    ${'a flag made of tags'}                           | ${'\u{1f3f4}\u{e0067}\u{e0062}\u{e0065}\u{e006e}\u{e0067}\u{e007f}'}
    ${'a regional indicator with a mark'}              | ${'\u{1f1eb}\u0301'}
    ${'a korean syllable'}                             | ${'\ud55c'}
    ${'a korean syllable made of jamos'}               | ${'\u1112\u1161\u11ab'}
    ${'a korean syllable followed by jamos'}           | ${'\uac00\u1161\u11ab'}
    ${'a leading jamo with a mark'}                    | ${'\u1112\u0301'}
    ${'a conjunct'}                                    | ${'\u0915\u094d\u0937'}
    ${'a conjunct with a vowel'}                       | ${'\u0915\u094d\u0937\u093f'}
    ${'a conjunct of three consonants'}                | ${'\u0938\u094d\u0924\u094d\u0930'}
    ${'a consonant with a linker and a vowel'}         | ${'\u0915\u094d\u093f'}
    ${'a consonant with a linker of another script'}   | ${'\u1000\u1039\u0903'}
    ${'a symbol not always being pictographic'}        | ${'\u2605\ufe0f'}
    ${'a line feed'}                                   | ${'\n'}
    ${'a carriage return followed by a line feed'}     | ${'\r\n'}
    ${'a tabulation'}                                  | ${'\t'}
    ${'a null character'}                              | ${'\0'}
    ${'a zero width space'}                            | ${'\u200b'}
    ${'a prepend with a digit'}                        | ${'\u0600\u0661'}
    ${'a prepend with a mark'}                         | ${'\u0600\u0301'}
    ${'a prepend with a vowel jamo'}                   | ${'\u0600\u1161'}
  `('should be able to produce $name', ({ grapheme }) => {
    expect(countGraphemes(grapheme)).toBe(1);
    expect(unicode().canShrinkWithoutContext(grapheme)).toBe(true);
  });

  it.each`
    name                                                     | value
    ${'an empty string'}                                     | ${''}
    ${'two letters'}                                         | ${'ab'}
    ${'two flags'}                                           | ${'\u{1f1eb}\u{1f1f7}\u{1f1e9}\u{1f1ea}'}
    ${'a mark alone'}                                        | ${'\u0301'}
    ${'a zero width joiner alone'}                           | ${'\u200d'}
    ${'a regional indicator alone'}                          | ${'\u{1f1eb}'}
    ${'a carriage return alone'}                             | ${'\r'}
    ${'a leading jamo alone'}                                | ${'\u1112'}
    ${'a vowel jamo alone'}                                  | ${'\u1161'}
    ${'a trailing jamo alone'}                               | ${'\u11ab'}
    ${'a prepend alone'}                                     | ${'\u0600'}
    ${'an emoji ending by a zero width joiner'}              | ${'\u{1f469}\u200d'}
    ${'an emoji ending by a skin tone and a joiner'}         | ${'\u{1f469}\u{1f3fd}\u200d'}
    ${'a consonant ending by a linker'}                      | ${'\u0915\u094d'}
    ${'a consonant ending by a linker and an accent'}        | ${'\u0915\u094d\u0301'}
    ${'a symbol not always pictographic ending by a joiner'} | ${'\u2605\u200d'}
    ${'symbols not always pictographic joined together'}     | ${'\u2605\u200d\u2605'}
    ${'a consonant ending by a linker of another script'}    | ${'\u0915\u1039'}
    ${'consonants not always linked together'}               | ${'\u1000\u1039\u1000'}
    ${'a mark added by Unicode 16.0'}                        | ${'a\u0897'}
    ${'a code point not assigned yet'}                       | ${'\u0378'}
    ${'half a surrogate pair'}                               | ${'\ud83d'}
    ${'a number'}                                            | ${1}
    ${'an array'}                                            | ${['a']}
  `('should not be able to produce $name', ({ value }) => {
    expect(unicode().canShrinkWithoutContext(value)).toBe(false);
  });

  it('should be able to shrink any of its graphemes without any context', async () => {
    await fc.assert(
      fc.property(unicode(), (grapheme) => {
        expect(unicode().canShrinkWithoutContext(grapheme)).toBe(true);
      }),
    );
  });

  it('should only shrink towards simpler graphemes it can produce', async () => {
    await fc.assert(
      fc.property(unicode(), (grapheme) => {
        for (const shrunk of unicode().shrink(grapheme, undefined)) {
          expect(countGraphemes(shrunk.value)).toBe(1);
          expect(unicode().canShrinkWithoutContext(shrunk.value)).toBe(true);
          expect(isSimpler(shrunk.value, grapheme)).toBe(true);
        }
      }),
    );
  });

  it('should shrink any failure down to a space when all graphemes fail', async () => {
    const graphemes: string[] = [];
    const failingProperty = fc.property(unicode(), (grapheme) => {
      graphemes.push(grapheme);
      return false;
    });
    await expect(fc.assert(failingProperty)).rejects.toThrow();
    expect(graphemes[graphemes.length - 1]).toBe(' ');
  });

  it.each`
    name                          | isFailing
    ${'more than one code point'} | ${(grapheme: string) => codePointsOf(grapheme).length > 1}
    ${'a zero width joiner'}      | ${(grapheme: string) => grapheme.includes('\u200d')}
    ${'a mark'}                   | ${(grapheme: string) => /\p{M}/u.test(grapheme)}
    ${'no ascii'}                 | ${(grapheme: string) => !/[\0-\x7f]/.test(grapheme)}
  `('should only try graphemes it can produce while shrinking failures having $name', async ({ isFailing }) => {
    const graphemes: string[] = [];
    const failingProperty = fc.property(unicode(), (grapheme) => {
      graphemes.push(grapheme);
      return !isFailing(grapheme);
    });
    await expect(fc.assert(failingProperty, { numRuns: 10_000 })).rejects.toThrow();
    for (const grapheme of graphemes) {
      expect(countGraphemes(grapheme)).toBe(1);
      expect(unicode().canShrinkWithoutContext(grapheme)).toBe(true);
    }
  });

  it.each`
    name                                 | grapheme                                                    | failing                  | expected
    ${'an accentuated letter'}           | ${'\u00e9'}                                                 | ${/^/}                   | ${' '}
    ${'a letter with accents'}           | ${'e\u0301\u0302\u0303'}                                    | ${/^/}                   | ${' '}
    ${'a letter with accents'}           | ${'e\u0301\u0302\u0303'}                                    | ${/\p{M}/u}              | ${' \u0300'}
    ${'a letter with accents'}           | ${'e\u0301\u0302\u0303'}                                    | ${/\u0302/}              | ${' \u0302'}
    ${'a letter with accents'}           | ${'e\u0301\u0302\u0303'}                                    | ${/e/}                   | ${'e'}
    ${'a family of emojis'}              | ${'\u{1f468}\u200d\u{1f469}\u200d\u{1f467}\u200d\u{1f466}'} | ${/^/}                   | ${'\u00a9'}
    ${'a family of emojis'}              | ${'\u{1f468}\u200d\u{1f469}\u200d\u{1f467}\u200d\u{1f466}'} | ${/\u200d/}              | ${'\u00a9\u200d\u00a9'}
    ${'a family of emojis'}              | ${'\u{1f468}\u200d\u{1f469}\u200d\u{1f467}\u200d\u{1f466}'} | ${/\u{1f467}/u}          | ${'\u00a9\u200d\u{1f467}'}
    ${'an emoji with a skin tone'}       | ${'\u{1f44d}\u{1f3fd}'}                                     | ${/\p{Emoji_Modifier}/u} | ${'\u00a9\u{1f3fb}'}
    ${'a flag'}                          | ${'\u{1f1eb}\u{1f1f7}'}                                     | ${/^/}                   | ${'\u{1f1e6}\u{1f1e6}'}
    ${'a flag'}                          | ${'\u{1f1eb}\u{1f1f7}'}                                     | ${/\u{1f1f7}/u}          | ${'\u{1f1e6}\u{1f1f7}'}
    ${'a korean syllable'}               | ${'\ud55c'}                                                 | ${/^/}                   | ${'\uac01'}
    ${'a korean syllable made of jamos'} | ${'\u1112\u1161\u11ab'}                                     | ${/^/}                   | ${'\u1100\u1160'}
    ${'a korean syllable made of jamos'} | ${'\u1112\u1161\u11ab'}                                     | ${/[\u11a8-\u11ff]/}     | ${'\u1100\u1160\u11a8'}
    ${'a conjunct with a vowel'}         | ${'\u0915\u094d\u0937\u093f'}                               | ${/^/}                   | ${'\u0915'}
    ${'a conjunct with a vowel'}         | ${'\u0915\u094d\u0937\u093f'}                               | ${/\u094d/}              | ${'\u0915\u094d\u0915'}
    ${'a keycap'}                        | ${'1\ufe0f\u20e3'}                                          | ${/\u20e3/}              | ${' \u20e3'}
    ${'a tabulation'}                    | ${'\t'}                                                     | ${/^/}                   | ${'\0'}
    ${'a prepend with a digit'}          | ${'\u0600\u0661'}                                           | ${/^/}                   | ${'\u0600 '}
  `('should shrink $name to $expected when graphemes matching $failing fail', ({ grapheme, failing, expected }) => {
    expect(shrinkWhile(grapheme, (candidate) => failing.test(candidate))).toBe(expected);
  });
});
