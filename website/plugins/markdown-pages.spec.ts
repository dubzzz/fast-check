import { describe, expect, it } from 'vitest';
import type { PluginRouteConfig } from '@docusaurus/types';
import {
  checkMarkdownAlternateLinks,
  findMarkdownAlternateLinks,
  getMarkdownPages,
  htmlToMarkdown,
} from './markdown-pages';

describe('getMarkdownPages', () => {
  it('should only keep the content pages', () => {
    // Arrange
    const routes: PluginRouteConfig[] = [
      {
        path: '/',
        component: '@site/src/pages/index.js',
        plugin: { name: 'docusaurus-plugin-content-pages', id: 'default' },
      },
      {
        path: '/docs',
        component: '@theme/DocsRoot',
        plugin: { name: 'docusaurus-plugin-content-docs', id: 'default' },
        routes: [
          {
            path: '/docs',
            component: '@theme/DocVersionRoot',
            routes: [
              { path: '/docs/introduction/', component: '@theme/DocItem' },
              { path: '/docs/category/advanced/', component: '@theme/DocCategoryGeneratedIndexPage' },
              { path: '/docs/tags/', component: '@theme/DocTagsListPage' },
            ],
          },
        ],
      },
      {
        path: '/blog/',
        component: '@theme/BlogListPage',
        plugin: { name: 'docusaurus-plugin-content-blog', id: 'default' },
      },
      {
        path: '/blog/tags/',
        component: '@theme/BlogTagsListPage',
        plugin: { name: 'docusaurus-plugin-content-blog', id: 'default' },
      },
      {
        path: '/blog/2023/05/16/post/',
        component: '@theme/BlogPostPage',
        plugin: { name: 'docusaurus-plugin-content-blog', id: 'default' },
      },
      {
        path: '/search/',
        component: '@theme/SearchPage',
        plugin: { name: 'docusaurus-theme-search-algolia', id: 'default' },
      },
    ];

    // Act
    const pages = getMarkdownPages(routes);

    // Assert
    expect(pages).toEqual([
      { pagePath: '/', markdownPath: '/index.md', kind: 'page' },
      { pagePath: '/blog/2023/05/16/post/', markdownPath: '/blog/2023/05/16/post/index.md', kind: 'blog-post' },
      { pagePath: '/docs/introduction/', markdownPath: '/docs/introduction/index.md', kind: 'doc' },
    ]);
  });
});

describe('htmlToMarkdown', () => {
  it('should convert the content of a doc page', async () => {
    // Arrange
    const html =
      '<html><body><nav>Navbar</nav><main><article><div class="theme-doc-markdown markdown">' +
      '<header><h1>Title</h1></header>' +
      '<h2 class="anchor" id="usage">Usage<a href="#usage" class="hash-link">​</a></h2>' +
      '<p>See <a href="../other/">other</a>.</p>' +
      '<div class="language-js codeBlockContainer_A theme-code-block"><div class="codeBlockTitle_B">test.js</div>' +
      '<div class="codeBlockContent_C"><pre class="prism-code language-js"><code>' +
      '<div class="token-line"><span class="token plain">a();</span><br></div>' +
      '<div class="token-line"><span class="token plain">b();</span><br></div>' +
      '</code></pre></div></div>' +
      '<div class="theme-admonition theme-admonition-tip alert"><div class="admonitionHeading_D"><svg></svg>tip</div>' +
      '<div class="admonitionContent_E"><p>Some tip</p></div></div>' +
      '<div class="tabs-container"><ul role="tablist"><li role="tab">npm</li><li role="tab">Yarn</li></ul>' +
      '<div><div role="tabpanel"><p>npm i</p></div><div role="tabpanel" hidden><p>yarn add</p></div></div></div>' +
      '<!-- comment --><bluesky-comments></bluesky-comments>' +
      '</div><footer>Edit this page</footer></article></main></body></html>';

    // Act
    const markdown = await htmlToMarkdown(html, 'https://fast-check.dev/docs/page/', 'doc');

    // Assert
    expect(markdown).toBe(
      [
        '# Title',
        '## Usage',
        'See [other](https://fast-check.dev/docs/other/).',
        '```js title="test.js"\na();\nb();\n```',
        '> **Tip**\n>\n> Some tip',
        '**npm**',
        'npm i',
        '**Yarn**',
        'yarn add',
      ].join('\n\n') + '\n',
    );
  });
});

describe('findMarkdownAlternateLinks', () => {
  it('should tell apart the links in <head> from the ones outside of it', () => {
    // Arrange
    const html =
      '<!doctype html><html><head><title>Page</title>' +
      '<link rel="alternate" href="https://fast-check.dev/docs/page/" hreflang="en">' +
      '<link rel="alternate" type="application/rss+xml" href="https://fast-check.dev/blog/rss.xml">' +
      '<link rel="alternate" type="text/markdown" href="https://fast-check.dev/docs/page/index.md">' +
      '</head><body><div><link rel="alternate" type="text/markdown" href="https://fast-check.dev/other.md"></div>' +
      '</body></html>';

    // Act
    const links = findMarkdownAlternateLinks(html);

    // Assert
    expect(links).toEqual({
      inHead: ['https://fast-check.dev/docs/page/index.md'],
      outsideHead: ['https://fast-check.dev/other.md'],
    });
  });

  it('should find the tags whatever the case of their attributes and the parameters of their type', () => {
    // Arrange
    const html =
      '<!doctype html><html><head>' +
      '<LINK REL="Alternate Other" TYPE="Text/Markdown; charset=utf-8" HREF="https://fast-check.dev/index.md">' +
      '</head><body></body></html>';

    // Act
    const links = findMarkdownAlternateLinks(html);

    // Assert
    expect(links).toEqual({ inHead: ['https://fast-check.dev/index.md'], outsideHead: [] });
  });
});

describe('checkMarkdownAlternateLinks', () => {
  const markdownUrl = 'https://fast-check.dev/docs/page/index.md';
  const htmlWith = (head: string, body = ''): string =>
    `<!doctype html><html><head><title>Page</title>${head}</head><body>${body}</body></html>`;
  const link = (href: string): string => `<link rel="alternate" type="text/markdown" href="${href}">`;

  it.each([
    ['a page having a Markdown version and advertising it', htmlWith(link(markdownUrl)), markdownUrl],
    ['a page having no Markdown version and not advertising any', htmlWith(''), undefined],
  ])('should accept %s', (_, html, expectedHref) => {
    expect(checkMarkdownAlternateLinks(html, expectedHref)).toEqual([]);
  });

  it.each([
    ['a page not advertising its Markdown version', htmlWith(''), markdownUrl],
    ['a page advertising another Markdown version', htmlWith(link('https://fast-check.dev/index.md')), markdownUrl],
    ['a page advertising its Markdown version twice', htmlWith(link(markdownUrl) + link(markdownUrl)), markdownUrl],
    ['a page advertising its Markdown version outside of <head>', htmlWith('', link(markdownUrl)), markdownUrl],
    ['a page advertising a Markdown version it does not have', htmlWith(link(markdownUrl)), undefined],
  ])('should reject %s', (_, html, expectedHref) => {
    expect(checkMarkdownAlternateLinks(html, expectedHref)).not.toEqual([]);
  });
});
