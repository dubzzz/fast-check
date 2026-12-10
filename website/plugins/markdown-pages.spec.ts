import { describe, expect, it } from 'vitest';
import type { PluginRouteConfig, Props } from '@docusaurus/types';
import { findMarkdownAlternateLinks, getDocCardLists, getMarkdownPages, toMarkdownPath } from './markdown-pages';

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

describe('getDocCardLists', () => {
  it('should list the items of the category linked to a doc', () => {
    // Arrange
    const docs = [
      { id: 'intro/index', title: 'Introduction', description: 'Start here', permalink: '/docs/intro/' },
      { id: 'intro/what', title: 'What?', description: 'The basics', permalink: '/docs/intro/what/' },
      { id: 'intro/deep/index', title: 'Deep', description: 'Going further', permalink: '/docs/intro/deep/' },
    ];
    const sidebars = {
      sidebar: [
        {
          type: 'category',
          label: 'Introduction',
          link: { type: 'doc', id: 'intro/index' },
          items: [
            { type: 'doc', id: 'intro/what' },
            { type: 'category', label: 'Deep dive', link: { type: 'doc', id: 'intro/deep/index' }, items: [] },
            { type: 'link', label: 'GitHub', href: 'https://github.com/dubzzz/fast-check' },
          ],
        },
      ],
    };
    const plugins = [
      { name: 'docusaurus-plugin-content-docs', content: { loadedVersions: [{ docs, sidebars }] } },
    ] as unknown as Props['plugins'];

    // Act
    const lists = getDocCardLists(plugins, 'https://fast-check.dev/');

    // Assert
    expect(lists.get('/docs/intro/')).toBe(
      [
        '- [What?](https://fast-check.dev/docs/intro/what.md): The basics',
        '- [Deep dive](https://fast-check.dev/docs/intro/deep.md): Going further',
        '- [GitHub](https://github.com/dubzzz/fast-check)',
      ].join('\n'),
    );
    expect(lists.get('/docs/intro/deep/')).toBe('');
  });
});

describe('findMarkdownAlternateLinks', () => {
  const url = 'https://fast-check.dev/docs/page/index.md';
  const link = `<link data-rh=true rel=alternate type=text/markdown href=${url} />`;
  const page = (head: string, body = ''): string =>
    `<!doctype html><html><head><link rel=alternate type=application/rss+xml href=/blog/rss.xml>${head}</head>` +
    `<body>${body}</body></html>`;

  it.each([
    ['no tag', page(''), []],
    ['a minified tag', page(link), [url]],
    ['a tag with quoted attributes', page(`<link rel="alternate" type="text/markdown" href="${url}">`), [url]],
    ['two tags', page(link + link), [url, url]],
    ['a tag after </head>', page('', link), undefined],
  ])('should handle %s', (_, html, expected) => {
    expect(findMarkdownAlternateLinks(html)).toEqual(expected);
  });
});
