import { copyFile, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { LoadContext, Plugin, PluginRouteConfig, Props, RouteConfig } from '@docusaurus/types';
import docusaurusPluginLLMs from 'docusaurus-plugin-llms';
import type { PluginOptions as LLMsPluginOptions } from 'docusaurus-plugin-llms';

/**
 * Serve a Markdown version of every content page at its URL + index.md, eg.: /docs/introduction/index.md.
 *
 * - Docs (including the generated API reference) and blog posts: docusaurus-plugin-llms already turns their sources
 *   into Markdown files such as /docs/introduction.md (the ones llms.txt links to). This plugin wraps it, so that these
 *   files exist when we copy them to the expected paths.
 * - The homepage (a React page) has no Markdown source: /index.md is a copy of the llms.txt index of the documentation,
 *   not a conversion of the text of the homepage.
 *
 * Listing pages (blog pagination, tags, archive, authors), the search page and the 404 page are not content pages:
 * they only aggregate or link to content that already has its own Markdown version.
 *
 * Content pages advertise their Markdown version with a <link rel="alternate" type="text/markdown"> in their <head>,
 * rendered by src/components/MarkdownAlternateLink. The build fails if the pages carrying it are not exactly the
 * content pages.
 */

/** Kind of content page, it drives where its Markdown comes from */
type MarkdownPageKind = 'doc' | 'blog-post' | 'page';

export type MarkdownPage = {
  /** URL path of the HTML page, eg.: /docs/introduction/ */
  pagePath: string;
  /** URL path of the Markdown version of the page, eg.: /docs/introduction/index.md */
  markdownPath: string;
  kind: MarkdownPageKind;
};

/**
 * Compute the URL path of the Markdown version of a page
 * - /docs/introduction/ -> /docs/introduction/index.md
 * - /some/page -> /some/page.md
 */
export function toMarkdownPath(pagePath: string): string {
  return pagePath.endsWith('/') ? `${pagePath}index.md` : `${pagePath}.md`;
}

/** Path of the Markdown file written by docusaurus-plugin-llms for a page, eg.: /docs/introduction/ -> /docs/introduction.md */
function toLLMsMarkdownPath(pagePath: string): string {
  return `${pagePath.replace(/\/+$/, '')}.md`;
}

// <MarkdownAlternateLink /> is rendered by src/theme/DocItem (docs), src/theme/BlogPostPage (blog posts) and
// src/pages/index.js (homepage), keep them in sync with this selection: the build checks it
function kindOfRoute(pluginName: string, route: RouteConfig): MarkdownPageKind | undefined {
  switch (pluginName) {
    case 'docusaurus-plugin-content-docs':
      // Excludes generated category indexes and tag pages
      return route.component === '@theme/DocItem' ? 'doc' : undefined;
    case 'docusaurus-plugin-content-blog':
      // Excludes the paginated list, tags, archive and authors pages
      return route.component === '@theme/BlogPostPage' ? 'blog-post' : undefined;
    case 'docusaurus-plugin-content-pages':
      return 'page';
    default:
      // Search page, 404 page...
      return undefined;
  }
}

/** List the content pages having a Markdown version */
export function getMarkdownPages(routes: readonly PluginRouteConfig[]): MarkdownPage[] {
  const pages: MarkdownPage[] = [];
  const visit = (pluginName: string, route: RouteConfig): void => {
    if (route.routes !== undefined) {
      // Layout route, the pages are its sub-routes
      for (const subRoute of route.routes) {
        visit(pluginName, subRoute);
      }
      return;
    }
    const kind = kindOfRoute(pluginName, route);
    if (kind !== undefined) {
      pages.push({ pagePath: route.path, markdownPath: toMarkdownPath(route.path), kind });
    }
  };
  for (const route of routes) {
    visit(route.plugin.name, route);
  }
  return pages.sort((a, b) => (a.pagePath < b.pagePath ? -1 : a.pagePath > b.pagePath ? 1 : 0));
}

// <DocCardList /> is kept as MDX by docusaurus-plugin-llms, we replace it by the list of links it renders

type SidebarItem = {
  type: string;
  id?: string;
  label?: string;
  href?: string;
  items?: SidebarItem[];
  link?: { type: string; id?: string; permalink?: string };
};
type DocsContent = {
  loadedVersions: {
    docs: { id: string; title: string; description: string; permalink: string }[];
    sidebars: Record<string, SidebarItem[]>;
  }[];
};

/** Compute the Markdown of the <DocCardList /> of each category page, by path of the page */
export function getDocCardLists(plugins: Props['plugins'], siteUrl: string): Map<string, string> {
  const lists = new Map<string, string>();
  for (const plugin of plugins) {
    if (plugin.name !== 'docusaurus-plugin-content-docs') {
      continue;
    }
    for (const version of (plugin.content as DocsContent).loadedVersions) {
      const docs = new Map(version.docs.map((doc) => [doc.id, doc]));
      const toCard = (item: SidebarItem): string[] => {
        const doc = docs.get((item.type === 'category' ? item.link?.id : item.id) ?? '');
        const label = item.label ?? doc?.title;
        // Same link targets as the ones of docusaurus-plugin-llms: the Markdown version of the docs
        const href = item.href ?? (doc !== undefined ? toLLMsMarkdownPath(doc.permalink) : item.link?.permalink);
        if (label === undefined || href === undefined) {
          return []; // eg.: html items
        }
        const description = doc?.description ? `: ${doc.description}` : '';
        return [`- [${label}](${new URL(href, siteUrl).href})${description}`];
      };
      const visit = (items: SidebarItem[]): void => {
        for (const item of items) {
          const linkedDoc = item.link?.type === 'doc' ? docs.get(item.link.id ?? '') : undefined;
          if (linkedDoc !== undefined) {
            lists.set(linkedDoc.permalink, (item.items ?? []).flatMap(toCard).join('\n'));
          }
          visit(item.items ?? []);
        }
      };
      for (const sidebar of Object.values(version.sidebars)) {
        visit(sidebar);
      }
    }
  }
  return lists;
}

/**
 * Find the targets of the <link rel=alternate type=text/markdown> tags of a page, undefined if one of them is not in
 * its <head>. The tags rendered by <Head> are minified as <link data-rh=true rel=alternate type=text/markdown href=… />
 */
export function findMarkdownAlternateLinks(html: string): string[] | undefined {
  const links = [...html.matchAll(/<link\b[^>]*\btype=["']?text\/markdown\b[^>]*>/gi)];
  if (links.some((link) => link.index > html.indexOf('</head>'))) {
    return undefined;
  }
  return links.map((link) => /\bhref=["']?([^"'\s>]+)/i.exec(link[0])?.[1] ?? '');
}

/** Check that the content pages, and only them, advertise their Markdown version once in their <head> */
async function checkMarkdownAlternateLinks(outDir: string, pages: MarkdownPage[], siteUrl: string): Promise<void> {
  const expectedLinks = new Map(
    pages.map((page) => [
      path.join(outDir, page.markdownPath.replace(/\.md$/, '.html')),
      new URL(page.markdownPath, siteUrl).href,
    ]),
  );
  const problems: string[] = [];
  for (const file of await readdir(outDir, { recursive: true })) {
    if (file.endsWith('.html')) {
      const links = findMarkdownAlternateLinks(await readFile(path.join(outDir, file), 'utf8'));
      const expected = expectedLinks.get(path.join(outDir, file)) ?? '';
      if (links === undefined || links.join(' ') !== expected) {
        problems.push(
          `- ${file}: expected [${expected}], found ${links === undefined ? 'a tag after </head>' : `[${links}]`}`,
        );
      }
    }
  }
  if (problems.length !== 0) {
    throw new Error(`Wrong <link rel=alternate type=text/markdown> tags:\n${problems.join('\n')}`);
  }
}

/** Wraps docusaurus-plugin-llms, it accepts the same options */
export default function markdownPagesPlugin(context: LoadContext, options: unknown): Plugin {
  const llmsOptions = options as LLMsPluginOptions;
  const llmsPlugin = docusaurusPluginLLMs(context, llmsOptions);
  return {
    name: 'markdown-pages',
    async postBuild(props) {
      // Docusaurus runs the postBuild of all the plugins concurrently, the files of docusaurus-plugin-llms must exist
      // before we read them
      await llmsPlugin.postBuild?.({ ...props, content: undefined });
      const { outDir, plugins, routes, siteConfig } = props;
      const docCardLists = getDocCardLists(plugins, siteConfig.url);
      const pages = getMarkdownPages(routes);
      for (const page of pages) {
        const markdownFile = path.join(outDir, page.markdownPath);
        if (page.kind === 'page') {
          // The homepage is a React page without Markdown source: we serve the llms.txt index of the documentation
          if (page.pagePath !== siteConfig.baseUrl) {
            throw new Error(`No Markdown version for the standalone page ${page.pagePath}`);
          }
          await copyFile(path.join(outDir, llmsOptions.llmsTxtFilename ?? 'llms.txt'), markdownFile);
          continue;
        }
        const llmsFile = path.join(outDir, toLLMsMarkdownPath(page.pagePath));
        const llmsMarkdown = await readFile(llmsFile, 'utf8').catch(() => {
          throw new Error(`docusaurus-plugin-llms did not generate ${llmsFile} for ${page.pagePath}`);
        });
        const markdown = llmsMarkdown.replace(/```mdx-code-block\n[^`]*<DocCardList \/>[^`]*\n```/g, () => {
          const list = docCardLists.get(page.pagePath);
          if (list === undefined) {
            throw new Error(`Unable to find the items listed by <DocCardList /> on ${page.pagePath}`);
          }
          return list;
        });
        // The files linked from llms.txt get the same content
        await writeFile(llmsFile, markdown);
        await writeFile(markdownFile, markdown);
      }
      await checkMarkdownAlternateLinks(outDir, pages, siteConfig.url);
    },
  };
}
