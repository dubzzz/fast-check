import { describe, it, expect } from 'vitest';
import type { RegexToken } from './TokenizeRegex.js';
import { tokenizeRegex } from './TokenizeRegex.js';
import { expandClassStringDisjunctions } from './ExpandClassStringDisjunctionRegexAst.js';

describe('expandClassStringDisjunctions', () => {
  it.each`
    regex
    ${/abc/v}
    ${/[a-z]+|(?:x[^y])?/v}
    ${/[[a-z]--\q{a|b}]/v}
  `('should return the same instance for $regex as it has no string literals to expand', ({ regex }) => {
    const ast = tokenizeRegex(regex);
    expect(expandClassStringDisjunctions(ast)).toBe(ast);
  });

  it('should only rebuild the nodes leading to string literals', () => {
    type Pattern = Extract<RegexToken, { type: 'Pattern' }>;
    const ast = tokenizeRegex(/a(b)[\q{cd}]/v) as Pattern;
    const expanded = expandClassStringDisjunctions(ast) as Pattern;
    expect(expanded).not.toBe(ast);
    const [elements, expandedElements] = [ast.alternatives[0].elements, expanded.alternatives[0].elements];
    expect(expandedElements[0]).toBe(elements[0]); // a
    expect(expandedElements[1]).toBe(elements[1]); // (b)
    expect(expandedElements[2]).not.toBe(elements[2]); // [\q{cd}]
  });

  // The class becomes a non-capturing group, hence the (?:...) of the equivalents. As in the spec, longer strings come
  // first, from the longest to the shortest, then the single characters and finally the empty string: the equivalents
  // do not only match the same strings, they also return the same matches with exec
  it.each`
    regex                    | equivalent
    ${/[\q{abc}]/v}          | ${/(?:abc)/v}
    ${/[a-z\q{xy|z}]/v}      | ${/(?:xy|[a-zz])/v}
    ${/[a-e\q{xy|z}]/v}      | ${/(?:xy|[a-ez])/v}
    ${/[\q{a|bc|def}]/v}     | ${/(?:def|bc|[a])/v}
    ${/[a\q{bc}d\q{e|fg}]/v} | ${/(?:bc|fg|[ade])/v}
    ${/[a\q{}]/v}            | ${/(?:[a]|)/v}
    ${/[\q{|bc}a]/v}         | ${/(?:bc|[a]|)/v}
    ${/[^\q{a|b}c]/v}        | ${/[^abc]/v}
    ${/[\q{ab}]|c/v}         | ${/(?:ab)|c/v}
    ${/x([\q{ab}c])+y/v}     | ${/x((?:ab|[c]))+y/v}
    ${/(?=[\q{ab}])/v}       | ${/(?=(?:ab))/v}
  `('should expand the string literals of $regex as $equivalent', ({ regex, equivalent }) => {
    expect(expandClassStringDisjunctions(tokenizeRegex(regex))).toEqual(tokenizeRegex(equivalent));
  });

  it.each`
    regex
    ${/[[a-z]--\q{ab}]/v}
    ${/[[\q{ab}]]/v}
  `(
    'should reject strings not made of exactly one character within nested classes or operations in $regex',
    ({ regex }) => {
      expect(() => expandClassStringDisjunctions(tokenizeRegex(regex))).toThrowError(/unicode sets/);
    },
  );

  it('should reject string literals found out of a class', () => {
    expect(() => expandClassStringDisjunctions({ type: 'ClassStringDisjunction', alternatives: [] })).toThrowError(
      /only supposed to be found in classes/,
    );
  });
});
