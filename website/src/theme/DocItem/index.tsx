import React from 'react';
import type { ReactNode } from 'react';
import DocItem from '@theme-original/DocItem';
import type DocItemType from '@theme/DocItem';
import type { WrapperProps } from '@docusaurus/types';
import MarkdownAlternateLink from '@site/src/components/MarkdownAlternateLink';

type Props = WrapperProps<typeof DocItemType>;

export default function DocItemWrapper(props: Props): ReactNode {
  return (
    <>
      <MarkdownAlternateLink />
      <DocItem {...props} />
    </>
  );
}
