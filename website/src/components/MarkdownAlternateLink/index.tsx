import React from 'react';
import type { ReactNode } from 'react';
import Head from '@docusaurus/Head';
import { useLocation } from '@docusaurus/router';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';

/**
 * Advertise the Markdown version of the current page (see postbuild/move-markdown-pages.mjs) in its <head>.
 *
 * Going through <Head> puts the tag in the <head> of the HTML generated at build time, and keeps it in sync with the
 * displayed page when navigating client-side.
 */
export default function MarkdownAlternateLink(): ReactNode {
  const { siteConfig } = useDocusaurusContext();
  const { pathname } = useLocation();
  // Same mapping as postbuild/move-markdown-pages.mjs: /docs/x/ is served as Markdown at /docs/x/index.md
  const markdownPath = pathname.endsWith('/') ? `${pathname}index.md` : `${pathname}.md`;
  return (
    <Head>
      <link rel="alternate" type="text/markdown" href={new URL(markdownPath, siteConfig.url).href} />
    </Head>
  );
}
