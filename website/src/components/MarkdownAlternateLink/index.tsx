import React from 'react';
import type { ReactNode } from 'react';
import Head from '@docusaurus/Head';
import { useLocation } from '@docusaurus/router';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';

export default function MarkdownAlternateLink(): ReactNode {
  const { siteConfig } = useDocusaurusContext();
  const { pathname } = useLocation();
  const markdownPath = pathname.endsWith('/') ? `${pathname}index.md` : `${pathname}.md`;
  return (
    <Head>
      <link rel="alternate" type="text/markdown" href={new URL(markdownPath, siteConfig.url).href} />
    </Head>
  );
}
