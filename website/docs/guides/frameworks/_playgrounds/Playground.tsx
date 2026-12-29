import React, { useEffect, useRef } from 'react';
import sdk from '@stackblitz/sdk';

type Props = {
  title: string;
  openFile: string;
  files: Record<string, string>;
};

export default function Playground({ title, openFile, files }: Props): React.JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (container === null) {
      return;
    }
    // The SDK replaces the element it receives by an iframe: hand it a child we own, not the node rendered by React
    const target = document.createElement('div');
    container.appendChild(target);
    void sdk.embedProject(
      target,
      { title, description: 'Interactive fast-check playground powered by Vitest', template: 'node', files },
      { height: 600, view: 'editor', openFile, clickToLoad: true, terminalHeight: 50 },
    );
    return () => {
      container.innerHTML = '';
    };
  }, [title, openFile, files]);

  return <div ref={containerRef} />;
}
