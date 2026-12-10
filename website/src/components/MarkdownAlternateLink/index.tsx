import React from 'react';
import type { ReactNode } from 'react';
import Head from '@docusaurus/Head';
import { useLocation } from '@docusaurus/router';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import { toMarkdownUrl } from '@site/plugins/markdown-path';

/**
 * Advertise the Markdown version of the current page (see plugins/markdown-pages.ts) in its <head>.
 *
 * Going through <Head> puts the tag in the <head> of the HTML generated at build time, and keeps it in sync with the
 * displayed page when navigating client-side. Like the canonical URL computed by Docusaurus, the URL of the page is
 * derived from the current location. The build checks that the resulting tags match the generated Markdown files.
 */
export default function MarkdownAlternateLink(): ReactNode {
  const { siteConfig } = useDocusaurusContext();
  const { pathname } = useLocation();
  return (
    <Head>
      <link rel="alternate" type="text/markdown" href={toMarkdownUrl(pathname, siteConfig.url)} />
    </Head>
  );
}
