import { everyVersion } from './data/UnicodeData.js';
import type { CodePointKind, CodePointProperties, UnicodeTables } from './UnicodeTables.js';
import { assertUnmappable, unmappableError } from './Unmappable.js';

/**
 * The code points of a grapheme, grouped according to the structure of the grapheme.
 * Putting all the code points one after the other gives back the grapheme.
 */
export type GraphemeSource = string | GraphemeSource[];

export const carriageReturnLineFeed = '\r\n';
export const zeroWidthJoiner = '\u200d';

/**
 * Build the grapheme out of its structured form
 */
export function graphemeMapper(source: GraphemeSource): string {
  return typeof source === 'string' ? source : source.map(graphemeMapper).join('');
}

/** A grapheme being parsed: its code points and their properties */
type Parsed = { codePoints: string[]; properties: CodePointProperties[] };

/** Find the first index starting at from for which the code point is not of the requested kind */
function skip(parsed: Parsed, from: number, kind: CodePointKind): number {
  let index = from;
  while (index !== parsed.codePoints.length && parsed.properties[index].kind === kind) {
    ++index;
  }
  return index;
}

/** Extract all the code points starting at from, they must all be marks */
function marksFrom(parsed: Parsed, from: number): string[] {
  assertUnmappable(skip(parsed, from, 'mark') === parsed.codePoints.length);
  return parsed.codePoints.slice(from);
}

/** Pictographic followed by any number of: extends, zero width joiner, pictographic. Then marks. */
function unmapEmoji({ codePoints, properties }: Parsed, start: number): GraphemeSource {
  const links: GraphemeSource[] = [];
  let from = start + 1; // first code point coming after the last pictographic
  for (let index = from; index !== codePoints.length; ++index) {
    if (properties[index].kind !== 'mark') {
      assertUnmappable(index !== from && codePoints[index - 1] === zeroWidthJoiner);
      links.push([codePoints.slice(from, index - 1), zeroWidthJoiner, codePoints[index]]);
      from = index + 1;
    }
  }
  return [codePoints[start], links, codePoints.slice(from)];
}

/** Consonant followed by any number of: transparents not being linkers, linker, transparents, consonant. Then marks. */
function unmapConjunct({ codePoints, properties }: Parsed, start: number): GraphemeSource {
  const links: GraphemeSource[] = [];
  let from = start + 1; // first code point coming after the last consonant
  for (let index = from; index !== codePoints.length; ++index) {
    if (properties[index].kind !== 'mark') {
      let linkerIndex = from;
      while (linkerIndex !== index && properties[linkerIndex].linker !== everyVersion) {
        ++linkerIndex;
      }
      assertUnmappable(linkerIndex !== index);
      links.push([
        codePoints.slice(from, linkerIndex),
        codePoints[linkerIndex],
        codePoints.slice(linkerIndex + 1, index),
        codePoints[index],
      ]);
      from = index + 1;
    }
  }
  return [codePoints[start], links, codePoints.slice(from)];
}

/** Leading jamos followed by: LVT syllable or LV syllable and vowel jamos or vowel jamos. Then trailing jamos and marks. Or leading jamos and marks. */
function unmapHangul(parsed: Parsed, start: number): GraphemeSource {
  const { codePoints, properties } = parsed;
  const afterLeadings = skip(parsed, start, 'leadingJamo');
  const leadings = codePoints.slice(start, afterLeadings);
  assertUnmappable(afterLeadings !== codePoints.length);
  switch (properties[afterLeadings].kind) {
    case 'syllableLVT': {
      const afterTrailings = skip(parsed, afterLeadings + 1, 'trailingJamo');
      const trailings = codePoints.slice(afterLeadings + 1, afterTrailings);
      return [leadings, codePoints[afterLeadings], trailings, marksFrom(parsed, afterTrailings)];
    }
    case 'syllableLV': {
      const afterVowels = skip(parsed, afterLeadings + 1, 'vowelJamo');
      const afterTrailings = skip(parsed, afterVowels, 'trailingJamo');
      const vowels = codePoints.slice(afterLeadings + 1, afterVowels);
      const trailings = codePoints.slice(afterVowels, afterTrailings);
      return [leadings, codePoints[afterLeadings], vowels, trailings, marksFrom(parsed, afterTrailings)];
    }
    case 'vowelJamo': {
      const afterVowels = skip(parsed, afterLeadings, 'vowelJamo');
      const afterTrailings = skip(parsed, afterVowels, 'trailingJamo');
      const vowels = codePoints.slice(afterLeadings, afterVowels);
      const trailings = codePoints.slice(afterVowels, afterTrailings);
      const marks = marksFrom(parsed, afterTrailings);
      return leadings.length !== 0 ? [leadings, vowels, trailings, marks] : [vowels, trailings, marks];
    }
    case 'trailingJamo': {
      assertUnmappable(leadings.length === 0);
      const afterTrailings = skip(parsed, afterLeadings, 'trailingJamo');
      return [codePoints.slice(afterLeadings, afterTrailings), marksFrom(parsed, afterTrailings)];
    }
    case 'mark':
      return [leadings, marksFrom(parsed, afterLeadings)];
    default:
      throw unmappableError;
  }
}

/**
 * Split the part of a grapheme coming after its prepends.
 * Some forms are only supported when preceded by a prepend as they would otherwise extend the grapheme coming before them.
 */
function unmapBody(parsed: Parsed, start: number, hasPrepend: boolean): GraphemeSource {
  const { codePoints, properties } = parsed;
  assertUnmappable(start !== codePoints.length);
  switch (properties[start].kind) {
    case 'base':
      if (properties[start].pictographic === everyVersion) {
        return unmapEmoji(parsed, start);
      }
      if (properties[start].consonant === everyVersion) {
        return unmapConjunct(parsed, start);
      }
      return [codePoints[start], marksFrom(parsed, start + 1)];
    case 'regionalIndicator':
      if (start + 1 !== codePoints.length && properties[start + 1].kind === 'regionalIndicator') {
        return [codePoints[start], codePoints[start + 1], marksFrom(parsed, start + 2)];
      }
      return [codePoints[start], marksFrom(parsed, start + 1)];
    case 'leadingJamo':
    case 'syllableLV':
    case 'syllableLVT':
      return unmapHangul(parsed, start);
    case 'vowelJamo':
    case 'trailingJamo':
      assertUnmappable(hasPrepend);
      return unmapHangul(parsed, start);
    case 'mark':
      assertUnmappable(hasPrepend);
      return marksFrom(parsed, start);
    default:
      throw unmappableError;
  }
}

/**
 * Build the unmapper for graphemes: it splits a grapheme into its structured form
 *
 * The unmapper only focuses on finding the structure, it does not fully validate it.
 * The arbitraries receiving the structured form are responsible to reject the forms they cannot produce.
 */
export function graphemeUnmapperFor(tables: UnicodeTables): (value: unknown) => GraphemeSource {
  return function graphemeUnmapper(value: unknown): GraphemeSource {
    assertUnmappable(typeof value === 'string');
    if (value === carriageReturnLineFeed) {
      return value;
    }
    const codePoints = Array.from(value);
    const parsed = { codePoints, properties: codePoints.map(tables.propertiesOf) };
    if (codePoints.length === 1 && parsed.properties[0].kind === 'control') {
      return value;
    }
    const numPrepends = skip(parsed, 0, 'prepend');
    const body = unmapBody(parsed, numPrepends, numPrepends !== 0);
    return numPrepends !== 0 ? [codePoints.slice(0, numPrepends), body] : body;
  };
}
