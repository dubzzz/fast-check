import { describe, expect, it } from 'vitest';
import { toMarkdownPath, toMarkdownUrl } from './markdown-path';

describe('toMarkdownPath', () => {
  it.each([
    ['/', '/index.md'],
    ['/docs/introduction/', '/docs/introduction/index.md'],
    ['/blog/2023/05/16/fast-check-loves-docusaurus/', '/blog/2023/05/16/fast-check-loves-docusaurus/index.md'],
    ['/some/page', '/some/page.md'],
  ])('should map %s to %s', (pagePath, markdownPath) => {
    expect(toMarkdownPath(pagePath)).toBe(markdownPath);
  });
});

describe('toMarkdownUrl', () => {
  it.each([
    ['/', 'https://fast-check.dev/index.md'],
    ['/docs/introduction/', 'https://fast-check.dev/docs/introduction/index.md'],
    ['/docs/api/functions/integer/', 'https://fast-check.dev/docs/api/functions/integer/index.md'],
  ])('should map %s to %s', (pagePath, markdownUrl) => {
    expect(toMarkdownUrl(pagePath, 'https://fast-check.dev/')).toBe(markdownUrl);
  });
});
