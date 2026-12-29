import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import type { RegexToken } from './TokenizeRegex.js';
import { tokenizeRegex } from './TokenizeRegex.js';
import { moveAnchorsToEdges } from './MoveAnchorsToEdgesRegexAst.js';

const move = (regex: RegExp) => moveAnchorsToEdges(tokenizeRegex(regex), regex);

describe('moveAnchorsToEdges', () => {
  it.each([
    { source: /a?^b$c?/, target: /^b$/ }, // only the empty string can precede ^ or follow $
    { source: /(a*)(^|b)c/, target: /(a*)bc|^c/ }, // one alternative going through ^, the other one not
    { source: /^(o|$)(n|$)$/, target: /^(?:o(?:n|)|)$/ }, // once $ reached, nothing can follow
    { source: /a|b^|c$d/, target: /a/ }, // drop the alternatives nothing can match
    { source: /(?:^a\n)?b/m, target: /b|^a\nb/m }, // optional ^
    { source: /(?:(?:^|,)a)+/, target: /(?:,a)+|^a(?:,a)*/ }, // only the first repetition can go through ^
    { source: /^(\d+(\.|$)){4}/, target: /^(?:\d+\.){4}|^(?:\d+\.){3}\d+$/ }, // only the last repetition can go through $
    { source: /(\d*(\.|$)){4}/, target: /(?:\d*\.){4}|(?:(?:\d*\.){3}\d*|(?:\d*\.){0,2}\d*)$/ }, // except if the ones following it are empty
    { source: /a?\b^b/, target: /^\bb/ }, // keep the other assertions
    { source: /^a\n^b$\nc$/m, target: /^a\nb\nc$/m }, // new lines already around ^ and $
    { source: /[^a]^b$\s*c?/m, target: /[\n\r\u2028\u2029]b[\n\r\u2028\u2029]\s*c?|[\n\r\u2028\u2029]b$/m }, // ask for new lines around ^ and $
    { source: /a\s\n?^b/m, target: /a(?:[\n\r\u2028\u2029]|\s\n)b/m }, // look for the new line further when followed by something that can be empty
    { source: /.^a|b/m, target: /b/m }, // . never matches a new line…
    { source: /.^a|b/ms, target: /[\n\r\u2028\u2029]a|b/ms }, // …except with the s flag
    { source: /[\s--[\n\r]]^a/mv, target: /[\u2028\u2029]a/mv }, // operations on classes
    { source: /(?:^a\n)+/m, target: /^(?:a\n|a\n(?:a\n)*a\n)/m }, // several repetitions can go through ^ when ending with a new line
    { source: /(?:^a\n){3}/m, target: /^a\n(?:a\n){1}a\n/m },
    { source: /b(?:^a|\n)*/m, target: /b(?:(?:\n)*|\n(?:\n)*a)/m }, // even if the first one does not go through ^
  ])('should transform $source into $target', ({ source, target }) => {
    expect(move(source)).toEqual(tokenizeRegex(target));
  });

  it.each([
    { regex: /ab/ },
    { regex: /^a|b$/ },
    { regex: /(^|\s)a+(\s|$)/ },
    { regex: /(?:(?:^a|b)c|d$)/ },
    { regex: /[a^][$b]\^\$/ },
    { regex: /(?=a^b)c/ },
  ])('should not touch $regex', ({ regex }) => {
    const ast = tokenizeRegex(regex);
    expect(moveAnchorsToEdges(ast, regex)).toBe(ast);
  });

  it.each([
    { regex: /a^$b/ },
    { regex: /$./ },
    { regex: /(a|b)^/ },
    { regex: /(?:^a){2}/ },
    { regex: /a^b/m },
    { regex: /[^\s]^b/m },
    { regex: /(?:^a$){2}/m },
  ])('should reject $regex as no string can match it', ({ regex }) => {
    expect(() => move(regex)).toThrowError(/Unable to satisfy the anchors/);
  });

  it.each([
    { flags: '', quantifiers: ['', '?', '*', '{2}', '{2,3}'] },
    { flags: 'm', quantifiers: [''] },
  ])('should match the same strings as the original regex with flags "$flags"', async ({ flags, quantifiers }) => {
    await fc.assert(
      fc.property(regexSource(quantifiers), (source) => {
        const regex = new RegExp(source, flags);
        expect(shortStringsMatching(moveToRegex(regex))).toEqual(shortStringsMatching(regex));
      }),
    );
  });

  it('should match some of the strings of the original regex when repeating ^ or $ with the m flag', async () => {
    await fc.assert(
      fc.property(regexSource(['', '?', '*', '{2}', '{2,3}']), (source) => {
        const regex = new RegExp(source, 'm');
        const movedRegex = moveToRegex(regex);
        expect(shortStringsMatching(regex)).toEqual(
          movedRegex !== matchingNothing ? expect.arrayContaining(shortStringsMatching(movedRegex)) : [],
        );
      }),
    );
  });
});

// Helpers

const matchingNothing = /(?!)/;

function moveToRegex(regex: RegExp): RegExp {
  let ast: RegexToken;
  try {
    ast = move(regex);
  } catch {
    return matchingNothing;
  }
  return new RegExp(toSource(ast), regex.flags);
}

// All the strings of at most 4 characters made of "a", "b" and "\n"
const units = ['', 'a', 'b', '\n'];
const shortStrings = units.flatMap((a) => units.flatMap((b) => units.flatMap((c) => units.map((d) => a + b + c + d))));

function shortStringsMatching(regex: RegExp): string[] {
  return shortStrings.filter((s) => regex.test(s));
}

function regexSource(quantifiers: string[]): fc.Arbitrary<string> {
  return fc.letrec<{ alternatives: string; element: string }>((tie) => ({
    alternatives: fc
      .array(fc.array(tie('element'), { maxLength: 3 }), { minLength: 1, maxLength: 2 })
      .map((alternatives) => alternatives.map((elements) => elements.join('')).join('|')),
    element: fc.oneof(
      { maxDepth: 1 },
      fc.constantFrom('^', '$', 'a', 'b?', '\\n', '\\s*', '.'),
      fc
        .tuple(tie('alternatives'), fc.constantFrom(...quantifiers))
        .map(([alternatives, quantifier]) => `(?:${alternatives})${quantifier}`),
    ),
  })).alternatives;
}

function toSource(astNode: RegexToken): string {
  switch (astNode.type) {
    case 'Pattern':
    case 'Group':
      return `(?:${astNode.alternatives.map(toSource).join('|')})`;
    case 'Alternative':
      return astNode.elements.map(toSource).join('');
    case 'CharacterClass':
      return `[${astNode.elements.map(toSource).join('')}]`;
    case 'Quantifier': {
      const max = astNode.max !== Number.POSITIVE_INFINITY ? astNode.max : '';
      return `${toSource(astNode.element)}{${astNode.min},${max}}`;
    }
    case 'Character':
      return `\\u${astNode.value.toString(16).padStart(4, '0')}`;
    case 'CharacterSet':
      return astNode.kind === 'any' ? '.' : '\\s';
    case 'Assertion':
      return astNode.kind === 'start' ? '^' : '$';
    default:
      throw new Error(`Unexpected token ${astNode.type}`);
  }
}
