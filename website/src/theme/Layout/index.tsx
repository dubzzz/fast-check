import React from 'react';
import type { ReactNode } from 'react';
import Layout from '@theme-original/Layout';
import type LayoutType from '@theme/Layout';
import type { WrapperProps } from '@docusaurus/types';
import useRouteContext from '@docusaurus/useRouteContext';
import MarkdownAlternateLink from '@site/src/components/MarkdownAlternateLink';

type Props = WrapperProps<typeof LayoutType>;

/**
 * Every standalone page (src/pages) has a Markdown version (see kindOfRoute in plugins/markdown-pages.ts).
 * Docs and blog posts also render this layout, but they advertise their Markdown version on their own.
 */
export default function LayoutWrapper(props: Props): ReactNode {
  const { plugin } = useRouteContext();
  return (
    <>
      {plugin.name === 'docusaurus-plugin-content-pages' && <MarkdownAlternateLink />}
      <Layout {...props} />
    </>
  );
}
