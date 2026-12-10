import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { negotiateFormat } from './accept-negotiation.ts';
import { createMarkdownNegotiation, markdownContentType } from './markdown-negotiation.ts';
import type { EdgeFunctionContext } from './markdown-negotiation.ts';

const origin = 'https://fast-check.dev';
const html = '<!doctype html><title>Introduction</title>';
const markdown = '# Introduction\n';

/** Static files as served by Netlify without the edge function */
const staticFiles: Record<string, { body: string; contentType: string }> = {
  '/docs/introduction/': { body: html, contentType: 'text/html; charset=UTF-8' },
  '/docs/introduction/index.md': { body: markdown, contentType: 'application/octet-stream' },
  '/docs/missing/': { body: html, contentType: 'text/html; charset=UTF-8' },
};

const markdownNegotiation = createMarkdownNegotiation({
  '/docs/introduction/': '/docs/introduction/index.md',
  '/docs/missing/': '/docs/missing/index.md',
});

/** Fake of the context given by Netlify, context.next() serving the static files */
function fakeContext(request: Request): EdgeFunctionContext & { fetchedPaths: string[] } {
  const fetchedPaths: string[] = [];
  return {
    fetchedPaths,
    async next(nextRequest?: Request) {
      const url = new URL((nextRequest ?? request).url);
      fetchedPaths.push(`${url.pathname}${url.search}`);
      const file = staticFiles[url.pathname];
      if (file === undefined) {
        return new Response('Not Found', { status: 404, headers: { 'Content-Type': 'text/plain' } });
      }
      return new Response(file.body, {
        headers: { 'Content-Type': file.contentType, Vary: 'Accept-Encoding', ETag: `"${url.pathname}"` },
      });
    },
  };
}

function get(path: string, headers: Record<string, string> = {}, method = 'GET'): Request {
  return new Request(`${origin}${path}`, { method, headers });
}

describe('createMarkdownNegotiation', () => {
  it('should serve the Markdown version at the URL of the page on Accept: text/markdown', async () => {
    // Arrange
    const request = get('/docs/introduction/', { Accept: 'text/markdown' });
    const context = fakeContext(request);

    // Act
    const response = await markdownNegotiation(request, context);

    // Assert
    expect(response?.status).toBe(200);
    expect(response?.headers.get('Content-Type')).toBe(markdownContentType);
    expect(response?.headers.get('Vary')).toBe('Accept-Encoding, Accept');
    expect(response?.headers.get('ETag')).toBe('"/docs/introduction/index.md"');
    expect(await response?.text()).toBe(markdown);
    expect(context.fetchedPaths).toEqual(['/docs/introduction/index.md']);
  });

  it.each([['text/html, text/markdown;q=0.5'], ['image/png'], ['*/*'], ['text/markdown;q=oops']])(
    'should serve the HTML version with Vary: Accept on Accept: %s',
    async (accept) => {
      // Arrange
      const request = get('/docs/introduction/', { Accept: accept });
      const context = fakeContext(request);

      // Act
      const response = await markdownNegotiation(request, context);

      // Assert
      expect(response?.status).toBe(200);
      expect(response?.headers.get('Content-Type')).toBe('text/html; charset=UTF-8');
      expect(response?.headers.get('Vary')).toBe('Accept-Encoding, Accept');
      expect(await response?.text()).toBe(html);
      expect(context.fetchedPaths).toEqual(['/docs/introduction/']);
    },
  );

  it('should serve the HTML version with Vary: Accept without Accept header', async () => {
    // Arrange
    const request = get('/docs/introduction/');
    const context = fakeContext(request);

    // Act
    const response = await markdownNegotiation(request, context);

    // Assert
    expect(response?.headers.get('Vary')).toBe('Accept-Encoding, Accept');
    expect(await response?.text()).toBe(html);
  });

  it('should keep the query string when serving the Markdown version', async () => {
    // Arrange
    const request = get('/docs/introduction/?ref=agent', { Accept: 'text/markdown' });
    const context = fakeContext(request);

    // Act
    const response = await markdownNegotiation(request, context);

    // Assert
    expect(await response?.text()).toBe(markdown);
    expect(context.fetchedPaths).toEqual(['/docs/introduction/index.md?ref=agent']);
  });

  it('should answer HEAD requests like GET ones', async () => {
    // Arrange
    const request = get('/docs/introduction/', { Accept: 'text/markdown' }, 'HEAD');
    const context = fakeContext(request);

    // Act
    const response = await markdownNegotiation(request, context);

    // Assert
    expect(response?.headers.get('Content-Type')).toBe(markdownContentType);
    expect(response?.headers.get('Vary')).toBe('Accept-Encoding, Accept');
  });

  it('should fall back to the HTML version when the Markdown version cannot be served', async () => {
    // Arrange
    const request = get('/docs/missing/', { Accept: 'text/markdown' });
    const context = fakeContext(request);

    // Act
    const response = await markdownNegotiation(request, context);

    // Assert
    expect(response?.status).toBe(200);
    expect(response?.headers.get('Content-Type')).toBe('text/html; charset=UTF-8');
    expect(response?.headers.get('Vary')).toBe('Accept-Encoding, Accept');
    expect(await response?.text()).toBe(html);
    expect(context.fetchedPaths).toEqual(['/docs/missing/index.md', '/docs/missing/']);
  });

  it.each([
    ['a page without Markdown version', get('/blog/tags/', { Accept: 'text/markdown' })],
    ['a Markdown file', get('/docs/introduction/index.md', { Accept: 'image/png' })],
    ['a path only differing by its trailing slash', get('/docs/introduction', { Accept: 'text/markdown' })],
    ['a POST request', get('/docs/introduction/', { Accept: 'text/markdown' }, 'POST')],
  ])('should leave %s untouched', async (_, request) => {
    // Arrange
    const context = fakeContext(request);

    // Act
    const response = await markdownNegotiation(request, context);

    // Assert
    expect(response).toBeUndefined();
    expect(context.fetchedPaths).toEqual([]);
  });

  it('should leave the request untouched if it cannot be negotiated', async () => {
    // Arrange
    const request = {
      method: 'GET',
      url: `${origin}/docs/introduction/`,
      headers: {
        get: () => {
          throw new Error('Unexpected error');
        },
      },
    } as unknown as Request;
    const context = fakeContext(request);

    // Act
    const response = await markdownNegotiation(request, context);

    // Assert
    expect(response).toBeUndefined();
    expect(context.fetchedPaths).toEqual([]);
  });

  it('should serve the version selected by negotiateFormat, always with Vary: Accept', async () => {
    const printableAsciiArb = fc.mapToConstant({ num: 95, build: (code) => String.fromCharCode(0x20 + code) });
    const acceptArb = fc.oneof(
      fc.string({ unit: printableAsciiArb }),
      fc
        .array(
          fc.tuple(
            fc.constantFrom('text/markdown', 'text/html', 'text/*', '*/*', 'image/png', 'application/json'),
            fc.constantFrom('', ';q=0', ';q=0.5', ';q=1'),
          ),
        )
        .map((ranges) => ranges.map(([mediaRange, weight]) => `${mediaRange}${weight}`).join(', ')),
    );
    await fc.assert(
      fc.asyncProperty(fc.option(acceptArb, { nil: undefined }), async (accept) => {
        // Arrange
        const request = get('/docs/introduction/', accept !== undefined ? { Accept: accept } : {});
        const context = fakeContext(request);

        // Act
        const response = await markdownNegotiation(request, context);

        // Assert
        const expectMarkdown = negotiateFormat(request.headers.get('Accept')) === 'markdown';
        expect(response?.status).toBe(200);
        expect(response?.headers.get('Vary')).toBe('Accept-Encoding, Accept');
        expect(await response?.text()).toBe(expectMarkdown ? markdown : html);
      }),
    );
  });
});
