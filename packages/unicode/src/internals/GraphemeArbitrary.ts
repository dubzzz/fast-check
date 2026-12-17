import { constant, oneof, tuple } from 'fast-check';
import type { Arbitrary } from 'fast-check';
import { codePoint, utf8Limits } from './CodePointArbitrary.js';
import { codePointSetFromRanges } from './CodePointSet.js';
import { everyVersion } from './data/UnicodeData.js';
import type { GraphemeSource } from './GraphemeMapper.js';
import { carriageReturnLineFeed, graphemeMapper, graphemeUnmapperFor, zeroWidthJoiner } from './GraphemeMapper.js';
import { shortArray } from './ShortArrayArbitrary.js';
import type { UnicodeTables } from './UnicodeTables.js';

/**
 * The marks usually found in emojis: the selector asking for the emoji presentation and the five skin tones
 */
const emojiModifiers = codePointSetFromRanges([
  [0xfe0f, 0xfe0f],
  [0x1f3fb, 0x1f3ff],
]);

/**
 * Check that a grapheme ending by a base followed by marks is complete: it will never absorb the grapheme coming after it.
 *
 * Two rules of Unicode could make it absorb its follower and we reject as soon as one applies for at least one version:
 * - a pictographic followed by extends and a zero width joiner absorbs the pictographic coming next
 * - a consonant followed by transparents including a linker absorbs the consonant coming next
 */
function isComplete(tables: UnicodeTables, base: string, marks: string[]): boolean {
  const { pictographic, consonant } = tables.propertiesOf(base);
  if (pictographic === 0 && consonant === 0) {
    return true; // none of the two rules can apply to such base
  }
  let extend = everyVersion; // versions for which the base has only been followed by extends
  let transparent = everyVersion; // versions for which the base has only been followed by transparents
  let linker = 0; // versions for which the base has been followed by at least one linker
  for (let index = 0; index !== marks.length; ++index) {
    if (index === marks.length - 1 && marks[index] === zeroWidthJoiner && (pictographic & extend) !== 0) {
      return false;
    }
    const mark = tables.propertiesOf(marks[index]);
    extend &= mark.extend;
    transparent &= mark.transparent;
    linker |= mark.linker;
  }
  return (consonant & transparent & linker) === 0;
}

/**
 * Build the arbitrary able to produce any grapheme made of the code points declared into tables.
 *
 * The arbitrary sticks to the graphemes staying unchanged whatever the graphemes around them.
 * As such it drops the ones starting by a code point that would extend the grapheme coming before it
 * and the ones that would absorb the grapheme coming after them.
 */
export function buildGraphemeArbitrary(tables: UnicodeTables): Arbitrary<string> {
  const control = codePoint(tables.control, utf8Limits);
  const prepend = codePoint(tables.prepend);
  const regionalIndicator = codePoint(tables.regionalIndicator);
  const leadingJamo = codePoint(tables.leadingJamo);
  const vowelJamo = codePoint(tables.vowelJamo);
  const trailingJamo = codePoint(tables.trailingJamo);
  const syllableLV = codePoint(tables.syllableLV);
  const syllableLVT = codePoint(tables.syllableLVT);
  const base = codePoint(tables.base, utf8Limits);
  const pictographic = codePoint(tables.pictographic);
  const consonant = codePoint(tables.consonant);
  const mark = codePoint(tables.mark, utf8Limits);
  const extend = codePoint(tables.extend, utf8Limits);
  const transparent = codePoint(tables.transparent, utf8Limits);
  const transparentNotLinker = codePoint(tables.transparentNotLinker, utf8Limits);
  const linker = codePoint(tables.linker);
  const emojiModifier = codePoint(emojiModifiers);
  const marks = shortArray(mark);

  // Any base not able to be joined to another one, with marks: a, e + acute accent, 1 + emoji selector + keycap...
  const simple = tuple(base, marks).filter(([first, tail]) => isComplete(tables, first, tail));

  // Pictographics joined together by zero width joiners, with marks: heart, thumbs up + skin tone, woman + joiner + rocket...
  // All pictographics share the same properties so we can check completeness against the first one
  const emojiLink = tuple(
    shortArray(oneof({ weight: 3, arbitrary: emojiModifier }, { weight: 1, arbitrary: extend })),
    constant(zeroWidthJoiner),
    pictographic,
  );
  const emojiMarks = shortArray(oneof({ weight: 3, arbitrary: emojiModifier }, { weight: 1, arbitrary: mark }));
  const emoji = tuple(pictographic, shortArray(emojiLink), emojiMarks).filter(([first, , tail]) =>
    isComplete(tables, first, tail),
  );

  // Consonants joined together by linkers, with marks: such sequences are called conjuncts in Indic scripts
  // All consonants share the same properties so we can check completeness against the first one
  const conjunctLink = tuple(shortArray(transparentNotLinker), linker, shortArray(transparent), consonant);
  const conjunct = tuple(consonant, shortArray(conjunctLink), marks).filter(([first, , tail]) =>
    isComplete(tables, first, tail),
  );

  // Two regional indicators, with marks: flags
  // A regional indicator alone would be joined to the next one, except if some marks stand between them
  const flag = oneof(
    { weight: 7, arbitrary: tuple(regionalIndicator, regionalIndicator, marks) },
    { weight: 1, arbitrary: tuple(regionalIndicator, shortArray(mark, 1)) },
  );

  // Korean syllables either precomposed or made of jamos, with marks
  // Leading jamos alone would be joined to the next syllable, except if some marks stand between them
  const hangul = oneof(
    { weight: 8, arbitrary: tuple(shortArray(leadingJamo), syllableLVT, shortArray(trailingJamo), marks) },
    {
      weight: 4,
      arbitrary: tuple(shortArray(leadingJamo), syllableLV, shortArray(vowelJamo), shortArray(trailingJamo), marks),
    },
    {
      weight: 3,
      arbitrary: tuple(shortArray(leadingJamo, 1), shortArray(vowelJamo, 1), shortArray(trailingJamo), marks),
    },
    { weight: 1, arbitrary: tuple(shortArray(leadingJamo, 1), shortArray(mark, 1)) },
  );

  // Prepends get followed by any of the forms above or by forms that can only be safely used after a prepend:
  // without the prepend they would extend the grapheme coming before them
  const prepended = tuple(
    shortArray(prepend, 1),
    oneof(
      { weight: 8, arbitrary: simple },
      { weight: 2, arbitrary: emoji },
      { weight: 2, arbitrary: conjunct },
      { weight: 2, arbitrary: hangul },
      { weight: 1, arbitrary: flag },
      { weight: 1, arbitrary: shortArray(mark, 1) },
      { weight: 1, arbitrary: tuple(shortArray(vowelJamo, 1), shortArray(trailingJamo), marks) },
      { weight: 1, arbitrary: tuple(shortArray(trailingJamo, 1), marks) },
    ),
  );

  const source: Arbitrary<GraphemeSource> = oneof(
    { withCrossShrink: true },
    { weight: 12, arbitrary: simple },
    { weight: 4, arbitrary: emoji },
    { weight: 2, arbitrary: conjunct },
    { weight: 2, arbitrary: hangul },
    { weight: 1, arbitrary: flag },
    { weight: 2, arbitrary: control },
    { weight: 1, arbitrary: constant(carriageReturnLineFeed) },
    { weight: 1, arbitrary: prepended },
  );
  return source.map(graphemeMapper, graphemeUnmapperFor(tables));
}
