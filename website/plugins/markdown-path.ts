/**
 * Location of the Markdown version of the pages (see markdown-pages.ts).
 *
 * This module is shared by the build (Node.js) and by the theme components advertising the Markdown version of the
 * pages (browser), it must not import anything.
 */

/**
 * Compute the URL path of the Markdown version of a page
 * - /docs/introduction/ -> /docs/introduction/index.md
 * - /some/page -> /some/page.md
 */
export function toMarkdownPath(pagePath: string): string {
  return pagePath.endsWith('/') ? `${pagePath}index.md` : `${pagePath}.md`;
}

/**
 * Compute the absolute URL of the Markdown version of a page
 * - /docs/introduction/ on https://fast-check.dev/ -> https://fast-check.dev/docs/introduction/index.md
 */
export function toMarkdownUrl(pagePath: string, siteUrl: string): string {
  return new URL(toMarkdownPath(pagePath), siteUrl).href;
}
