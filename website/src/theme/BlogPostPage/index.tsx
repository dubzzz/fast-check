import React from 'react';
import type { ReactNode } from 'react';
import BlogPostPage from '@theme-original/BlogPostPage';
import type BlogPostPageType from '@theme/BlogPostPage';
import type { WrapperProps } from '@docusaurus/types';
import MarkdownAlternateLink from '@site/src/components/MarkdownAlternateLink';

type Props = WrapperProps<typeof BlogPostPageType>;

/** Every blog post has a Markdown version (see kindOfRoute in plugins/markdown-pages.ts) */
export default function BlogPostPageWrapper(props: Props): ReactNode {
  return (
    <>
      <MarkdownAlternateLink />
      <BlogPostPage {...props} />
    </>
  );
}
