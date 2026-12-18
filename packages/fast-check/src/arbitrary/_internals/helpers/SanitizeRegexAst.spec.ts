import { describe, it, expect } from 'vitest';
import { addMissingDotStar, removeEmptyRepetitions } from './SanitizeRegexAst.js';
import { tokenizeRegex } from './TokenizeRegex.js';

describe('removeEmptyRepetitions', () => {
  it.each`
    source              | target
    ${/^(){10}$/}       | ${/^(?:)$/}
    ${/^(?:x{0}){10}$/} | ${/^(?:)$/}
    ${/^(?:^|$){10}a$/} | ${/^(?:)a$/}
  `('should transform $source into $target', ({ source, target }) => {
    expect(removeEmptyRepetitions(tokenizeRegex(source), source.multiline)).toEqual(tokenizeRegex(target));
  });

  it.each`
    source
    ${/^(?:^|$){10}a$/m}
    ${/^(?:a?){3}$/}
  `('should return $source as is', ({ source }) => {
    const ast = tokenizeRegex(source);
    expect(removeEmptyRepetitions(ast, source.multiline)).toBe(ast);
  });
});

describe('addMissingDotStar', () => {
  it.each`
    source              | target
    ${/a/}              | ${/^.*a.*$/}
    ${/abc/}            | ${/(?:^.*a)b(?:c.*$)/}
    ${/[a-z]/}          | ${/^.*[a-z].*$/}
    ${/a|b/}            | ${/(?:^.*a.*$)|(?:^.*b.*$)/}
    ${/(a)/}            | ${/^.*(a).*$/}
    ${/(a|b)/}          | ${/((?:^.*a.*$)|(?:^.*b.*$))/ /* original group altered */}
    ${/(a|^b$)/}        | ${/((?:^.*a.*$)|^b$)/ /* original group altered */}
    ${/(^|b)a($|c)/}    | ${/(^|(?:^.*b))a($|(?:c.*$))/ /* original group altered */}
    ${/(?<toto>a)/}     | ${/^.*(?<toto>a).*$/}
    ${/(^|\s)a+(\s|$)/} | ${/(^|(?:^.*\s))a+((?:\s.*$)|$)/}
  `('should transform $source into $target', ({ source, target }) => {
    const sourceAst = tokenizeRegex(source);
    const targetAst = tokenizeRegex(target);

    const transformedSourceAst = addMissingDotStar(sourceAst);
    expect(transformedSourceAst).toEqual(targetAst);

    const twiceTransformedSourceAst = addMissingDotStar(transformedSourceAst);
    expect(twiceTransformedSourceAst).toEqual(transformedSourceAst);
  });
});
