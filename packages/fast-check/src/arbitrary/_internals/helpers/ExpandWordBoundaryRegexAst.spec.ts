import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import type { RegexToken } from './TokenizeRegex.js';
import { tokenizeRegex } from './TokenizeRegex.js';
import { expandWordBoundaries } from './ExpandWordBoundaryRegexAst.js';

const flagsOf = (regex: RegExp) => ({ unicode: regex.unicode || regex.unicodeSets, dotAll: regex.dotAll });
const expand = (regex: RegExp) => expandWordBoundaries(tokenizeRegex(regex), flagsOf(regex));

describe('expandWordBoundaries', () => {
  it.each`
    regex                 | equivalent
    ${/\bcat\b/}          | ${/(?:^|\W)cat(?:\W|$)/}
    ${/\Bcat\B/}          | ${/\wcat\w/}
    ${/\bcat|dog\b/}      | ${/(?:^|\W)cat|dog(?:\W|$)/}
    ${/^\bcat\b$/}        | ${/^cat$/}
    ${/^\B$/}             | ${/^$/}
    ${/foo\b-bar/}        | ${/foo-bar/}
    ${/\w+\B\w+/}         | ${/\w+\w+/}
    ${/\w+\b\s*\w+/}      | ${/\w+\s+\w+/}
    ${/^\d+\B\d*$/}       | ${/^\d+\d+$/}
    ${/\b-?\d+/}          | ${/\w-\d+|(?:^|\W)\d+/}
    ${/(?:a\b-)+/}        | ${/(?:a-)+/}
    ${/(?:foo\bbar|baz)/} | ${/(?:baz)/}
    ${/a\b(?:x\by)?-/}    | ${/a-/}
    ${/\bc(?=\bd)/}       | ${/(?:^|\W)c(?=\bd)/}
  `('should expand the word boundaries of $regex as $equivalent', ({ regex, equivalent }) => {
    expect(expand(regex)).toEqual(tokenizeRegex(equivalent));
  });

  it.each`
    regex
    ${/\b(?:cat|dog)/}
    ${/(?:cat|dog)\b/}
    ${/(?:\bcat|dog)/}
    ${/\b(\w+)/}
    ${/\b(?:ab)+/}
    ${/\b[\w&&[a-z]]/v}
    ${/\b\p{RGI_Emoji}/v}
    ${/$\b/}
    ${/\b^/}
    ${/\b(?=a)/}
    ${/(a)\1\b/}
  `(
    'should reject word boundaries next to anything but characters, classes or their repetitions in $regex',
    ({ regex }) => {
      expect(() => expand(regex)).toThrowError(/only supported next to/);
    },
  );

  it.each`
    regex
    ${/foo\bbar/}
    ${/\w\b\w/}
    ${/\b\B/}
    ${/^\b$/}
    ${/(?:a\bb|c\B-)/}
  `('should reject word boundaries no string can satisfy in $regex', ({ regex }) => {
    expect(() => expand(regex)).toThrowError(/No string can satisfy/);
  });

  it.each`
    regex
    ${/\b[\w.]+@\w+\.\w+\b/}
    ${/[a-z-]+\b[a-z-]+/}
    ${/foo\b.*\bbar/}
    ${/\b.\b/s}
    ${/\b\S+\b/}
    ${/\bÉcole\b/}
    ${/\b\p{L}+\b/u}
    ${/\B\P{L}/u}
    ${/^\w+\b/m}
  `('should accept the same strings as $regex', async ({ regex }) => {
    const rewritten = new RegExp(toSource(expand(regex), flagsOf(regex).unicode), regex.flags);
    await fc.assert(
      fc.property(
        fc.string({
          unit: fc.constantFrom('a', 'b', 'c', 'f', 'o', 'r', '-', '.', '@', ' ', '_', '1', 'É', '\n', '🐱'),
          maxLength: 12,
        }),
        (value) => {
          expect(rewritten.test(value)).toBe(regex.test(value));
        },
      ),
      { numRuns: 1000 },
    );
  });

  it('should accept the same strings as any regex made of characters, classes, their repetitions and word boundaries', async () => {
    await fc.assert(
      fc.property(
        boundedRegex(),
        fc.array(fc.string({ unit: fc.constantFrom('a', 'b', '-', '_', ' ', '1', 'é', '\n'), maxLength: 8 }), {
          minLength: 1,
          maxLength: 10,
        }),
        (regex, values) => {
          let rewritten: RegExp;
          try {
            rewritten = new RegExp(toSource(expand(regex), flagsOf(regex).unicode), regex.flags);
          } catch (err) {
            expect(String(err)).toMatch(/No string can satisfy/);
            for (const value of values) {
              expect(regex.test(value)).toBe(false);
            }
            return;
          }
          for (const value of values) {
            expect(rewritten.test(value)).toBe(regex.test(value));
          }
        },
      ),
    );
  });
});

// Helpers

function boundedRegex(): fc.Arbitrary<RegExp> {
  const boundary = fc.constantFrom('', '', '\\b', '\\B');
  const chunk = fc
    .tuple(
      boundary,
      fc.constantFrom('a', '-', ' ', 'é', '.', '\\w', '\\W', '\\d', '\\D', '\\s', '\\S', '[a-]', '[^a]', '[\\w.]'),
      fc.constantFrom('', '', '?', '*', '+', '{2}', '{0,2}', '{1,3}'),
    )
    .map((parts) => parts.join(''));
  const alternative = fc
    .tuple(fc.constantFrom('', '^'), fc.array(chunk, { maxLength: 4 }), boundary, fc.constantFrom('', '$'))
    .map(([start, chunks, lastBoundary, end]) => `${start}${chunks.join('')}${lastBoundary}${end}`);
  return fc
    .tuple(fc.array(alternative, { minLength: 1, maxLength: 3 }), fc.constantFrom('', 'm', 's', 'u', 'ms'))
    .map(([alternatives, flags]) => new RegExp(alternatives.join('|'), flags));
}

function characterSource(codePoint: number): string {
  return codePoint <= 0xffff ? `\\u${codePoint.toString(16).padStart(4, '0')}` : `\\u{${codePoint.toString(16)}}`;
}

function toSource(node: RegexToken, unicode: boolean): string {
  const sourceOf = (n: RegexToken) => toSource(n, unicode);
  switch (node.type) {
    case 'Pattern':
      return node.alternatives.map(sourceOf).join('|');
    case 'Alternative':
      return node.elements.map(sourceOf).join('');
    case 'Group':
      return `(?:${node.alternatives.map(sourceOf).join('|')})`;
    case 'CapturingGroup':
      return `(${node.alternatives.map(sourceOf).join('|')})`;
    case 'Quantifier':
      return `(?:${sourceOf(node.element)}){${node.min},${node.max === Number.POSITIVE_INFINITY ? '' : node.max}}`;
    case 'Character':
      return characterSource(node.value);
    case 'CharacterClassRange': {
      const max = unicode ? node.max.value : Math.min(node.max.value, 0xffff);
      return node.min.value <= max ? `${characterSource(node.min.value)}-${characterSource(max)}` : '';
    }
    case 'CharacterClass':
      return `[${node.negate ? '^' : ''}${node.elements.map(sourceOf).join('')}]`;
    case 'CharacterSet':
      switch (node.kind) {
        case 'any':
          return '.';
        case 'property':
          return `\\${node.negate ? 'P' : 'p'}{${node.value !== null ? `${node.key}=${node.value}` : node.key}}`;
        default:
          return `\\${node.negate ? node.kind[0].toUpperCase() : node.kind[0]}`;
      }
    case 'Assertion':
      if (node.kind === 'start' || node.kind === 'end') {
        return node.kind === 'start' ? '^' : '$';
      }
      break;
  }
  throw new Error(`Unexpected node in a regex free of word boundaries: ${node.type}`);
}
