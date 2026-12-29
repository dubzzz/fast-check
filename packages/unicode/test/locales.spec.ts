import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { unicode } from '../src/main.js';

// Locales of languages having sequences often perceived as a single letter: digraphs, conjuncts, syllables, vowels
// written before consonants... They are the most likely ones to get tailored grapheme clusters one day.
const locales = [
  'sk',
  'cs',
  'hu',
  'nl',
  'es',
  'cy',
  'pl',
  'hr',
  'sq',
  'hi',
  'bn',
  'ta',
  'ml',
  'th',
  'lo',
  'my',
  'km',
  'ko',
  'ja',
  'zh',
  'ar',
  'he',
  'el',
  'tr',
];

// Graphemes that could be merged together by a tailoring, all of them can be produced by unicode
const tailoringCandidates = [
  ['c', 'h'], // Slovak and Czech digraph, the example of tailoring given by UAX #29
  ['C', 'h'],
  ['d', 'z', 's'], // Hungarian trigraph
  ['d', '\u{17e}'], // Slovak and Croatian digraph
  ['i', 'j'], // Dutch digraph
  ['l', 'l'], // Spanish and Welsh digraph
  ['r', 'r'], // Spanish digraph
  ['n', 'y'], // Hungarian digraph
  ['s', 'z'], // Hungarian and Polish digraph
  ['d', 'd'], // Welsh digraph
  ['k', '\u{2b7}'], // Letter with a modifier letter, the other example of tailoring given by UAX #29
  ['\u{915}', '\u{937}'], // Devanagari consonants not joined by a virama
  ['\u{e40}', '\u{e01}'], // Thai vowel written before its consonant
  ['\u{ec0}', '\u{e81}'], // Lao vowel written before its consonant
  ['\u{644}', '\u{627}'], // Arabic lam and alef, often rendered as a ligature
  ['\u{d55c}', '\u{ae00}'], // Korean syllables
  ['\u{30ab}', '\u{30fc}'], // Japanese katakana followed by a prolonged sound mark
];

describe.each(locales)('unicode with locale %s', (locale) => {
  const segmenter = new Intl.Segmenter(locale, { granularity: 'grapheme' });

  function segment(value: string): string[] {
    return Array.from(segmenter.segment(value), (data) => data.segment);
  }

  it('should really segment for the requested locale', () => {
    // Otherwise the runtime would silently fall back to another locale and the other tests would be meaningless
    expect(segmenter.resolvedOptions().locale).toBe(locale);
  });

  it('should produce graphemes staying unchanged when concatenated together', async () => {
    await fc.assert(
      fc.property(fc.array(unicode(), { minLength: 1 }), (graphemes) => {
        expect(segment(graphemes.join(''))).toEqual(graphemes);
      }),
    );
  });

  it('should not merge graphemes that a tailoring could merge', () => {
    for (const graphemes of tailoringCandidates) {
      for (const grapheme of graphemes) {
        expect(unicode().canShrinkWithoutContext(grapheme), `${grapheme} cannot be produced`).toBe(true);
      }
      expect(segment(graphemes.join(''))).toEqual(graphemes);
    }
  });
});
