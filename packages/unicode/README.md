# `@fast-check/unicode`

![fast-check logo](https://fast-check.dev/assets/images/logo.png)

Unicode primitive to build any grapheme with `fast-check`

<a href="https://npmx.dev/package/@fast-check/unicode"><img src="https://badge.fury.io/js/@fast-check%2Funicode.svg" alt="npm version" /></a>
<a href="https://npmx.dev/package/@fast-check/unicode"><img src="https://img.shields.io/npm/dm/@fast-check%2Funicode" alt="monthly downloads" /></a>
<a href="https://github.com/dubzzz/fast-check/blob/main/packages/unicode/LICENSE"><img src="https://img.shields.io/npm/l/@fast-check%2Funicode.svg" alt="License" /></a>

---

## Why?

This package provides `unicode`: an arbitrary able to build any grapheme. Every value it produces is a single grapheme, so it can be passed as `unit` to `string`.

It covers:

- single code points: letters, digits, ideographs, symbols, private use code points...
- code points followed by any number of combining marks: a letter with one accent, with ten accents...
- emojis and their variations: skin tones, emoji or text presentation, keycaps, sequences joined by zero width joiners...
- flags, either made of regional indicators or of tags
- Korean syllables, either precomposed or made of jamos
- conjuncts: consonants of Indic scripts joined together by a linker
- controls, including line feed and carriage return followed by line feed
- graphemes starting by prepended marks such as the Arabic number sign

## Easy to use

```js
import { string } from 'fast-check';
import { unicode } from '@fast-check/unicode';

const graphemeArb = unicode(); // a single grapheme
const textArb = string({ unit: unicode() }); // a string made of graphemes
```

Values shrink towards graphemes made of fewer and smaller code points. The simplest one is the space. Shrinking also works for values coming without any context such as the ones passed as examples.

## Grapheme definition and locales

`unicode` produces exactly one grapheme as defined by the default rules of [UAX #29](https://www.unicode.org/reports/tr29/), the same for Unicode 15.1, 16.0 and 17.0. Joining N of them gives exactly N graphemes, each one being one of the produced values. Locale tailorings are not supported. Node 22 and later apply none to graphemes: `Intl.Segmenter` gives the same graphemes for every locale.

For instance, UAX #29 mentions that a locale could tailor "ch" into a single grapheme for Slovak. `unicode` may produce `c` and `h`, and joining them gives two graphemes, as `Intl.Segmenter` does for every locale in Node, Slovak included.

## Graphemes that stay graphemes

The graphemes produced by `unicode` stay unchanged whatever the graphemes around them: joining N of them gives a string made of exactly N graphemes.

As a consequence, `unicode` does not produce the sequences that would only be graphemes when isolated. Next to other graphemes, they would merge with them:

- a combining mark or a zero width joiner alone: it would extend the grapheme coming before it
- a regional indicator alone: it would form a flag with the next one
- a carriage return alone: it would be joined to a following line feed
- a leading, vowel or trailing jamo alone: it would be joined to the next or to the previous syllable
- a prepended mark alone: it would be joined to the next grapheme
- an emoji ending by a zero width joiner: it would be joined to the next emoji
- a consonant ending by a linker: it would be joined to the next consonant

Most of them can still be produced as soon as another code point protects them. For instance a regional indicator followed by an accent or a vowel jamo preceded by a prepended mark.

## Supported versions of Unicode

The definition of a grapheme depends on the version of Unicode. This package follows the rules and the code points shared by Unicode 15.1, 16.0 and 17.0: the versions shipped with the releases of Node 22. The graphemes it produces are the same graphemes for all of them.

Some code points do not behave the same way from one of these versions to another:

- 100 code points are never produced, most of them are combining marks added after Unicode 15.1
- others are only used in forms giving the same graphemes for all versions. For instance, the black star was pictographic before Unicode 17.0: it can be produced, but never joined to another symbol by a zero width joiner

Code points not assigned as of Unicode 17.0 and halves of surrogate pairs are never produced either.

The data is built out of the Unicode Character Database by `scripts/generate-data.mjs`.

## Minimal requirements

| @fast-check/unicode | fast-check                        | Node                                                             |
| ------------------- | --------------------------------- | ---------------------------------------------------------------- |
| **0.0**             | ^4.10.3 \|\| ^5.0.0<sup>(1)</sup> | ≥20.19.0<sup>(2)</sup> (fast-check 4)<br>≥22.12.0 (fast-check 5) |

<details>
<summary>More details...</summary>

1. Prereleases of fast-check matching `>=5.0.0-alpha <5.0.0` are also supported.
2. Requires support for `require(esm)`.

The package does not rely on the version of Unicode supported by the runtime. If you run it on a runtime with a version of Unicode older than 15.1 or newer than 17.0, its `Intl.Segmenter` may not split some of the graphemes the same way.

</details>
