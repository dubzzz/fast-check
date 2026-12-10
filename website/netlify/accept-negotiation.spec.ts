import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { negotiateFormat, parseAccept, varyOnAccept } from './accept-negotiation.ts';

// Helpers to build Accept headers from media-ranges

type Range = {
  type: string;
  subtype: string;
  parameters: [string, string][];
  /** Weight in thousandths, undefined for no explicit q */
  quality: number | undefined;
};

/** Variations of the formatting of an Accept header that should not change its meaning */
type Format = {
  flipCase: boolean[];
  whitespaces: string[];
  paddedQuality: boolean;
};

function formatQuality(quality: number, padded: boolean): string {
  const integerPart = quality === 1000 ? '1' : '0';
  const decimalPart = String(quality % 1000).padStart(3, '0');
  return padded ? `${integerPart}.${decimalPart}` : `${integerPart}.${decimalPart}`.replace(/\.?0+$/, '') || '0';
}

function serializeAccept(ranges: readonly Range[], format?: Format): string {
  let counter = 0;
  const whitespace = (): string =>
    format === undefined ? '' : format.whitespaces[counter++ % format.whitespaces.length];
  const cased = (value: string): string => {
    if (format === undefined) {
      return value;
    }
    const offset = counter++;
    return [...value]
      .map((char, index) =>
        format.flipCase[(offset + index) % format.flipCase.length] ? char.toUpperCase() : char.toLowerCase(),
      )
      .join('');
  };
  return ranges
    .map((range) => {
      let serialized = `${whitespace()}${cased(range.type)}/${cased(range.subtype)}`;
      for (const [name, value] of range.parameters) {
        serialized += `${whitespace()};${whitespace()}${cased(name)}=${cased(value)}`;
      }
      if (range.quality !== undefined) {
        serialized += `${whitespace()};${whitespace()}${cased('q')}=${formatQuality(range.quality, format?.paddedQuality ?? false)}`;
      }
      return `${serialized}${whitespace()}`;
    })
    .join(',');
}

// Arbitraries

const qualityArb = fc.integer({ min: 0, max: 1000 });
const tokenArb = fc.stringMatching(/^[a-z][a-z0-9.+-]{0,8}$/);
const wildcardTypeArb = fc.constantFrom<[string, string]>(['*', '*'], ['text', '*']);
const otherTypeArb = fc
  .oneof(
    fc.constantFrom<[string, string]>(
      ['text', 'plain'],
      ['image', 'png'],
      ['image', 'webp'],
      ['application', 'json'],
      ['application', 'xhtml+xml'],
      ['application', 'xml'],
    ),
    fc.tuple(tokenArb, tokenArb),
  )
  .filter(([type, subtype]) => type !== 'text' || (subtype !== 'html' && subtype !== 'markdown'));
const mediaTypeArb = fc.oneof(
  fc.constantFrom<[string, string]>(['text', 'html'], ['text', 'markdown']),
  wildcardTypeArb,
  otherTypeArb,
);
const parameterArb = fc.oneof(
  fc.constantFrom<[string, string]>(['charset', 'utf-8'], ['charset', 'iso-8859-1']),
  fc.tuple(fc.constantFrom('level', 'variant'), tokenArb),
);

function rangeArb(mediaTypeArb: fc.Arbitrary<[string, string]>): fc.Arbitrary<Range> {
  return fc
    .record({
      mediaType: mediaTypeArb,
      parameters: fc.array(parameterArb, { maxLength: 2 }),
      quality: fc.option(qualityArb, { nil: undefined }),
    })
    .map(({ mediaType: [type, subtype], parameters, quality }) => ({ type, subtype, parameters, quality }));
}
const anyRangeArb = rangeArb(mediaTypeArb);
const formatArb: fc.Arbitrary<Format> = fc.record({
  flipCase: fc.array(fc.boolean(), { minLength: 1 }),
  whitespaces: fc.array(fc.constantFrom('', ' ', '  ', '\t', ' \t'), { minLength: 1 }),
  paddedQuality: fc.boolean(),
});

/** Insert items into an array, at positions given modulo the length */
function insertAt<T>(items: readonly T[], insertions: readonly (readonly [T, number])[]): T[] {
  const result = [...items];
  for (const [item, position] of insertions) {
    result.splice(position % (result.length + 1), 0, item);
  }
  return result;
}

describe('negotiateFormat', () => {
  it.each([
    // Required examples
    ['text/markdown', 'markdown'],
    ['text/html, text/markdown;q=0.5', 'html'],
    ['image/png', 'none'],
    // Missing or empty header
    [null, 'html'],
    [undefined, 'html'],
    ['', 'html'],
    [' , ,', 'html'],
    // Wildcards alone are ties, only an explicit text/markdown gives Markdown on ties
    ['*/*', 'html'],
    ['text/*', 'html'],
    ['text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8', 'html'],
    ['text/markdown, text/html', 'markdown'],
    ['text/html, text/markdown', 'markdown'],
    ['text/markdown, */*', 'markdown'],
    // Qualities
    ['text/html;q=0.5, text/markdown;q=0.9', 'markdown'],
    ['text/markdown, */*;q=0.1', 'markdown'],
    ['text/markdown, text/html;q=0.999', 'markdown'],
    ['text/*;q=0.5, text/html;q=0.1', 'markdown'],
    ['text/markdown;q=0.2, text/markdown;q=0.8, text/html;q=0.5', 'markdown'],
    // q=0 means not acceptable
    ['text/markdown;q=0', 'none'],
    ['text/markdown;q=0, */*', 'html'],
    ['*/*;q=0, text/markdown', 'markdown'],
    ['text/*, text/markdown;q=0', 'html'],
    ['text/html;q=0, text/markdown;q=0.001', 'markdown'],
    // The most specific media-range wins
    ['text/*;q=0.9, text/markdown;q=0.3', 'html'],
    ['text/markdown;charset=utf-8;q=0.9, text/markdown;q=0.1, text/html;q=0.5', 'markdown'],
    ['text/markdown;charset=utf-8;q=0.1, text/markdown;q=0.9, text/html;q=0.5', 'html'],
    // Media-ranges with parameters only apply if the representation has them
    ['text/markdown;charset="UTF-8"', 'markdown'],
    ['text/markdown;charset=iso-8859-1, text/html;q=0.1', 'html'],
    ['text/markdown;variant=CommonMark', 'none'],
    // Extension parameters after the weight are ignored
    ['text/markdown;q=0.5;foo=bar, text/html;q=0.4', 'markdown'],
    // Case and whitespaces
    ['TEXT/MarkDown ; Q=0.8 , Text/HTML;q=0.7', 'markdown'],
    ['\ttext/markdown\t;\tq=1.000\t', 'markdown'],
    [' , text/markdown ,, ', 'markdown'],
    ['text/markdown;', 'markdown'],
    ['text/markdown;;q=0.5,text/html;q=0.4', 'markdown'],
    // Malformed headers are disregarded
    ['text/markdown;q=abc', 'html'],
    ['text/markdown;q=1.5', 'html'],
    ['text/markdown;q=0.1234', 'html'],
    ['text/markdown;q=', 'html'],
    ['text/markdown;q', 'html'],
    ['text/markdown, garbage', 'html'],
    ['text/markdown text/html', 'html'],
    ['*/markdown', 'html'],
    ['text/', 'html'],
    ['text/markdown;charset="utf-8', 'html'],
  ])('should negotiate %j as %s', (accept, expected) => {
    expect(negotiateFormat(accept)).toBe(expected);
  });

  it('should not change its choice when adding q=0 for other types', () => {
    fc.assert(
      fc.property(
        fc.array(anyRangeArb, { minLength: 1 }),
        fc.array(fc.tuple(otherTypeArb, fc.nat())),
        (ranges, others) => {
          // Arrange
          const notAcceptable = others.map(([[type, subtype], position]): [Range, number] => [
            { type, subtype, parameters: [], quality: 0 },
            position,
          ]);
          const withNotAcceptable = insertAt(ranges, notAcceptable);

          // Act / Assert
          expect(negotiateFormat(serializeAccept(withNotAcceptable))).toBe(negotiateFormat(serializeAccept(ranges)));
        },
      ),
    );
  });

  it('should not depend on the order of the media-ranges', () => {
    fc.assert(
      fc.property(
        fc
          .array(anyRangeArb)
          .chain((ranges) =>
            fc.tuple(
              fc.constant(ranges),
              fc.shuffledSubarray(ranges, { minLength: ranges.length, maxLength: ranges.length }),
            ),
          ),
        ([ranges, shuffledRanges]) => {
          expect(negotiateFormat(serializeAccept(shuffledRanges))).toBe(negotiateFormat(serializeAccept(ranges)));
        },
      ),
    );
  });

  it('should not depend on the case or whitespaces of the header', () => {
    fc.assert(
      fc.property(fc.array(anyRangeArb), formatArb, (ranges, format) => {
        expect(negotiateFormat(serializeAccept(ranges, format))).toBe(negotiateFormat(serializeAccept(ranges)));
      }),
    );
  });

  it('should serve Markdown when text/markdown is explicitly given a higher quality than text/html', () => {
    fc.assert(
      fc.property(
        fc.array(fc.tuple(anyRangeArb, fc.nat())),
        fc.tuple(qualityArb, qualityArb).filter(([a, b]) => a !== b),
        fc.nat(),
        fc.nat(),
        (others, [qualityA, qualityB], markdownPosition, htmlPosition) => {
          // Arrange
          const otherRanges = others
            .map(([range]) => range)
            .filter((range) => range.type !== 'text' || (range.subtype !== 'html' && range.subtype !== 'markdown'));
          const markdown: Range = {
            type: 'text',
            subtype: 'markdown',
            parameters: [],
            quality: Math.max(qualityA, qualityB),
          };
          const html: Range = { type: 'text', subtype: 'html', parameters: [], quality: Math.min(qualityA, qualityB) };
          const ranges = insertAt(otherRanges, [
            [markdown, markdownPosition],
            [html, htmlPosition],
          ]);

          // Act / Assert
          expect(negotiateFormat(serializeAccept(ranges))).toBe('markdown');
        },
      ),
    );
  });

  it('should never serve Markdown when only wildcards are given', () => {
    fc.assert(
      fc.property(fc.array(rangeArb(wildcardTypeArb)), (ranges) => {
        expect(negotiateFormat(serializeAccept(ranges))).not.toBe('markdown');
      }),
    );
  });

  it('should never throw whatever the header', () => {
    const headerArb = fc.oneof(
      fc.string({ unit: 'binary' }),
      fc.string({ unit: fc.constantFrom(...new Set('text/markdown;html*,= q0.1"\\\t')) }),
    );
    fc.assert(
      fc.property(headerArb, (accept) => {
        expect(['html', 'markdown', 'none']).toContain(negotiateFormat(accept));
      }),
    );
  });
});

describe('parseAccept', () => {
  it('should parse quoted-strings containing separators', () => {
    // Arrange
    const accept = 'text/plain;foo="a,b;c=\\"d\\"";q=0.5, text/html';

    // Act
    const ranges = parseAccept(accept);

    // Assert
    expect(ranges).toEqual([
      { type: 'text', subtype: 'plain', parameters: new Map([['foo', 'a,b;c="d"']]), quality: 500 },
      { type: 'text', subtype: 'html', parameters: new Map(), quality: 1000 },
    ]);
  });
});

describe('varyOnAccept', () => {
  it.each([
    [null, 'Accept'],
    ['', 'Accept'],
    ['Accept-Encoding', 'Accept-Encoding, Accept'],
    ['Accept-Encoding,Origin', 'Accept-Encoding, Origin, Accept'],
    ['accept', 'accept'],
    ['*', '*'],
  ])('should turn Vary: %j into %j', (vary, expected) => {
    expect(varyOnAccept(vary)).toBe(expected);
  });

  it('should always vary on Accept, and be idempotent', () => {
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom('Accept-Encoding', 'Origin', 'Cookie', 'accept', 'ACCEPT', 'Accept')),
        (fields) => {
          // Arrange
          const vary = fields.join(', ');

          // Act
          const updatedVary = varyOnAccept(vary);

          // Assert
          const acceptFields = updatedVary.split(', ').filter((field) => field.toLowerCase() === 'accept');
          expect(acceptFields.length).toBe(
            Math.max(1, fields.filter((field) => field.toLowerCase() === 'accept').length),
          );
          expect(varyOnAccept(updatedVary)).toBe(updatedVary);
        },
      ),
    );
  });
});
