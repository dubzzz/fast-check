import { describe, expect, it } from 'vitest';
import type { UnicodeFlag } from './AddMissingCasesRegexAst.js';
import { addMissingCases } from './AddMissingCasesRegexAst.js';
import { tokenizeRegex } from './TokenizeRegex.js';

function addMissingCasesFor(regex: RegExp) {
  return addMissingCases(tokenizeRegex(regex), regex.flags.replace('i', '') as UnicodeFlag);
}

describe('addMissingCases', () => {
  it.each`
    regex                        | equivalent
    ${/a/i}                      | ${/[aA]/}
    ${/A/i}                      | ${/[Aa]/}
    ${/^a-1.\d\b$/i}             | ${/^[aA]-1.\d\b$/}
    ${/a+|(b(?:c))(?<name>d)/i}  | ${/[aA]+|([bB](?:[cC]))(?<name>[dD])/}
    ${/(?=a)(?!b)(?<=c)(?<!d)/i} | ${/(?=[aA])(?![bB])(?<=[cC])(?<![dD])/}
    ${/(a)\1/i}                  | ${/([aA])\1/}
    ${/[a-z0-9_]/i}              | ${/[a-z0-9_A-Z]/}
    ${/[a-zA-F]/i}               | ${/[a-zA-FG-Z]/}
    ${/[a-zA-Z]/i}               | ${/[a-zA-Z]/}
    ${/[^a-cx]/i}                | ${/[^a-cxA-CX]/}
    ${/[\wé]/i}                  | ${/[\wéÉ]/}
    ${/[\W\S\D]/i}               | ${/[\W\S\D]/}
    ${new RegExp('[]|[^]', 'i')} | ${new RegExp('[]|[^]')}
    ${/𐐀/i}                      | ${/𐐀/}
    ${/𐐀/iu}                     | ${/[𐐀𐐨]/u}
    ${/[a-z_]/iu}                | ${/[a-z_[A-Zſ\u{212a}]]/v}
    ${/[^a-z]/iu}                | ${/[^a-zA-Zſ\u{212a}]/u}
    ${/[\p{RGI_Emoji}a-c]/iv}    | ${/[\p{RGI_Emoji}a-cA-C]/v}
    ${/\w/iu}                    | ${/[\w[ſ\u{212a}]]/v}
    ${/\W/iu}                    | ${/[^\wſ\u{212a}]/u}
    ${/[\W_]/iu}                 | ${/[[^\wſ\u{212a}]_]/v}
    ${/[^\w\s]/iu}               | ${/[^\w\sſ\u{212a}]/u}
    ${/\d\s\p{Nd}\P{Nd}/iu}      | ${/\d\s\p{Nd}\P{Nd}/u}
    ${/\p{ASCII}/iu}             | ${/[\p{ASCII}[ſ\u{212a}]]/v}
    ${/\P{ASCII}/iu}             | ${/[\P{ASCII}[KSks]]/v}
    ${/[a[^b]]/iv}               | ${/[a[^bB]A]/v}
    ${/[[a-c]--[AB]--c]/iv}      | ${/[[a-c[A-C]]--[ABa-b]--[cC]]/v}
    ${/[^\w&&[a-c]]/iv}          | ${/[^[\w[ſ\u{212a}]]&&[a-c[A-C]]]/v}
    ${/[\q{b|1||A}c]/iv}         | ${/[\q{B|b|1||A|a}cC]/v}
  `('should replace $regex by $equivalent', ({ regex, equivalent }) => {
    expect(addMissingCasesFor(regex)).toEqual(tokenizeRegex(equivalent));
  });

  // One example per reason not to use toUpperCase and toLowerCase
  it.each([
    // Several characters share the same upper case
    { regex: /σ/i, equivalent: /[σΣς]/ },
    { regex: /σ/iu, equivalent: /[σΣς]/u },
    { regex: /σ/iv, equivalent: /[σΣς]/v },
    // The upper case, S, only matches with u or v
    { regex: /ſ/i, equivalent: /ſ/ },
    { regex: /ſ/iu, equivalent: /[ſSs]/u },
    { regex: /ſ/iv, equivalent: /[ſSs]/v },
    // The upper case, I, never matches
    { regex: /ı/i, equivalent: /ı/ },
    { regex: /ı/iu, equivalent: /ı/u },
    { regex: /ı/iv, equivalent: /ı/v },
    // The upper case, SS, is made of two characters
    { regex: /ß/i, equivalent: /ß/ },
    { regex: /ß/iu, equivalent: /[ßẞ]/u },
    { regex: /ß/iv, equivalent: /[ßẞ]/v },
    // The upper cases of a range are not always a range: À-Ÿ also contains × and Ā
    { regex: /[à-ÿ]/i, equivalent: /[à-ÿÀ-ÖØ-ÞŸ]/ },
    { regex: /[à-ÿ]/iu, equivalent: /[à-ÿ[À-ÖØ-ÞŸ\u{212b}]]/v },
    { regex: /[à-ÿ]/iv, equivalent: /[à-ÿ[À-ÖØ-ÞŸ\u{212b}]]/v },
    // The ends of a range do not always have the same case: z-A is invalid
    { regex: /[Z-a]/i, equivalent: /[Z-aAz]/ },
    { regex: /[Z-a]/iu, equivalent: /[Z-a[Az]]/v },
    { regex: /[Z-a]/iv, equivalent: /[Z-a[Az]]/v },
  ])('should rely on the regex engine to replace $regex by $equivalent', ({ regex, equivalent }) => {
    expect(addMissingCasesFor(regex)).toEqual(tokenizeRegex(equivalent));
  });

  it.each(['&&', '--'])('should go through classes chaining thousands of %s operations', (operator) => {
    const operations = `${operator}[1-9]`.repeat(20_000);
    const regex = new RegExp(`[[a-c]${operations}]`, 'iv');
    expect(() => addMissingCasesFor(regex)).not.toThrow();
  });
});
