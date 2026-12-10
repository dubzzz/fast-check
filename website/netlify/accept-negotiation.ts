/**
 * Content negotiation between the HTML and the Markdown versions of a page, based on the `Accept` request header.
 * See https://www.rfc-editor.org/rfc/rfc9110#section-12.5.1
 *
 * This module is pure and dependency-free: it runs both in the Netlify Edge Function (Deno) and in the tests (Node).
 */

/**
 * Format to serve:
 * - html: the HTML version is preferred, or the `Accept` header is missing or malformed
 * - markdown: the Markdown version is preferred
 * - none: none of them is acceptable
 */
export type NegotiatedFormat = 'html' | 'markdown' | 'none';

/** A media-range of the `Accept` header, eg.: text/markdown;q=0.5 */
export type MediaRange = {
  /** Lowercase type, '*' for any */
  type: string;
  /** Lowercase subtype, '*' for any */
  subtype: string;
  /** Parameters of the media-range, the weight (q) excluded, with lowercase names */
  parameters: ReadonlyMap<string, string>;
  /** Weight of the media-range in thousandths: from 0 (not acceptable) to 1000 */
  quality: number;
};

type Representation = {
  type: string;
  subtype: string;
  parameters: ReadonlyMap<string, string>;
};

// Both versions are served with charset=utf-8
const htmlRepresentation: Representation = {
  type: 'text',
  subtype: 'html',
  parameters: new Map([['charset', 'utf-8']]),
};
const markdownRepresentation: Representation = {
  type: 'text',
  subtype: 'markdown',
  parameters: new Map([['charset', 'utf-8']]),
};

// tchar as defined by https://www.rfc-editor.org/rfc/rfc9110#section-5.6.2
const tokenCharRegex = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]$/;
// qvalue as defined by https://www.rfc-editor.org/rfc/rfc9110#section-12.4.2
const qualityRegex = /^(?:0(?:\.[0-9]{0,3})?|1(?:\.0{0,3})?)$/;

function parseQuality(value: string): number | undefined {
  if (!qualityRegex.test(value)) {
    return undefined;
  }
  const [integerPart, decimalPart = ''] = value.split('.');
  return Number(integerPart) * 1000 + Number(decimalPart.padEnd(3, '0'));
}

/**
 * Parse the value of an `Accept` header into its media-ranges.
 * Return undefined if the value is malformed: the caller should then disregard the header.
 */
export function parseAccept(accept: string): MediaRange[] | undefined {
  const ranges: MediaRange[] = [];
  let index = 0;
  const skipWhitespaces = (): void => {
    while (accept[index] === ' ' || accept[index] === '\t') {
      index += 1;
    }
  };
  const readToken = (): string => {
    const start = index;
    while (index < accept.length && tokenCharRegex.test(accept[index])) {
      index += 1;
    }
    return accept.slice(start, index);
  };
  const readQuotedString = (): string | undefined => {
    let value = '';
    index += 1; // opening quote
    while (index < accept.length) {
      const char = accept[index];
      index += 1;
      if (char === '"') {
        return value;
      }
      if (char === '\\') {
        if (index >= accept.length) {
          return undefined;
        }
        value += accept[index];
        index += 1;
      } else {
        value += char;
      }
    }
    return undefined; // unterminated quoted-string
  };

  while (true) {
    skipWhitespaces();
    if (index >= accept.length) {
      return ranges;
    }
    if (accept[index] === ',') {
      // Empty list elements have to be ignored
      index += 1;
      continue;
    }
    const type = readToken().toLowerCase();
    if (type === '' || accept[index] !== '/') {
      return undefined;
    }
    index += 1;
    const subtype = readToken().toLowerCase();
    if (subtype === '' || (type === '*' && subtype !== '*')) {
      return undefined;
    }
    const parameters = new Map<string, string>();
    let quality: number | undefined = undefined;
    while (true) {
      skipWhitespaces();
      if (index >= accept.length || accept[index] === ',') {
        break;
      }
      if (accept[index] !== ';') {
        return undefined;
      }
      index += 1;
      skipWhitespaces();
      if (index >= accept.length || accept[index] === ',' || accept[index] === ';') {
        continue; // empty parameter, eg.: text/html;
      }
      const name = readToken().toLowerCase();
      skipWhitespaces(); // tolerated even if not allowed by the RFC
      if (name === '' || accept[index] !== '=') {
        return undefined;
      }
      index += 1;
      skipWhitespaces(); // tolerated even if not allowed by the RFC
      const value = accept[index] === '"' ? readQuotedString() : readToken();
      if (value === undefined || value === '') {
        return undefined;
      }
      if (quality !== undefined) {
        // Extension parameters following the weight do not restrict the media-range, they are ignored
        continue;
      }
      if (name === 'q') {
        quality = parseQuality(value);
        if (quality === undefined) {
          return undefined;
        }
      } else {
        parameters.set(name, value);
      }
    }
    ranges.push({ type, subtype, parameters, quality: quality ?? 1000 });
  }
}

/** Does the media-range apply to the representation? Its parameters, if any, have to be the ones of the representation */
function matches(range: MediaRange, representation: Representation): boolean {
  if (range.type !== '*' && range.type !== representation.type) {
    return false;
  }
  if (range.subtype !== '*' && range.subtype !== representation.subtype) {
    return false;
  }
  for (const [name, value] of range.parameters) {
    // Only parameters with case-insensitive values (charset) are used by our representations
    if (representation.parameters.get(name)?.toLowerCase() !== value.toLowerCase()) {
      return false;
    }
  }
  return true;
}

/** 0 for * / *, 1 for type / *, 2 for type / subtype */
function levelOf(range: MediaRange): number {
  return range.type === '*' ? 0 : range.subtype === '*' ? 1 : 2;
}

/** Compare the specificity of two media-ranges: text/markdown;charset=utf-8 > text/markdown > text/* > * / * */
function compareSpecificity(a: MediaRange, b: MediaRange): number {
  return levelOf(a) - levelOf(b) || a.parameters.size - b.parameters.size;
}

type Acceptance = {
  /** Quality of the representation in thousandths, 0 when not acceptable */
  quality: number;
  /** Did the client explicitly ask for this very media type (not through a wildcard)? */
  explicit: boolean;
};

/** Quality given by the client to the representation: the one of the most specific media-range applying to it */
function acceptanceOf(ranges: readonly MediaRange[], representation: Representation): Acceptance {
  let best: MediaRange | undefined = undefined;
  for (const range of ranges) {
    if (!matches(range, representation)) {
      continue;
    }
    const comparison = best === undefined ? 1 : compareSpecificity(range, best);
    // Equally specific media-ranges are not supposed to be repeated, the highest quality wins to be order independent
    if (comparison > 0 || (comparison === 0 && best !== undefined && range.quality > best.quality)) {
      best = range;
    }
  }
  return best === undefined
    ? { quality: 0, explicit: false }
    : { quality: best.quality, explicit: levelOf(best) === 2 };
}

/**
 * Select the version of a page to serve given the `Accept` header of the request.
 *
 * - Compare the qualities given to text/html and text/markdown, the most specific media-range applying to each of
 *   them giving its quality (eg.: text/markdown > text/* > * / *), q=0 meaning not acceptable
 * - On a tie, Markdown is only served if the client named text/markdown explicitly: the * / * of browsers and
 *   text/* alone give HTML
 * - A missing, empty or malformed `Accept` header gives HTML
 */
export function negotiateFormat(accept: string | null | undefined): NegotiatedFormat {
  if (accept === null || accept === undefined) {
    return 'html';
  }
  const ranges = parseAccept(accept);
  if (ranges === undefined || ranges.length === 0) {
    return 'html';
  }
  const html = acceptanceOf(ranges, htmlRepresentation);
  const markdown = acceptanceOf(ranges, markdownRepresentation);
  if (html.quality === 0 && markdown.quality === 0) {
    return 'none';
  }
  if (markdown.quality > html.quality || (markdown.quality === html.quality && markdown.explicit)) {
    return 'markdown';
  }
  return 'html';
}

/** Add Accept to the value of a `Vary` header, if not already there */
export function varyOnAccept(vary: string | null | undefined): string {
  const fields = (vary ?? '')
    .split(',')
    .map((field) => field.trim())
    .filter((field) => field !== '');
  if (fields.some((field) => field === '*' || field.toLowerCase() === 'accept')) {
    return fields.join(', ');
  }
  return [...fields, 'Accept'].join(', ');
}
