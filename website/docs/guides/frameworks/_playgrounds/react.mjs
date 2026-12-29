// Files of the StackBlitz playground embedded in ../react.md
// Tests pass as is: follow the comment flagged "Bug" in the sources to bring the bug back
export const reactPlayground = {
  title: 'fast-check + React playground',
  openFile: 'Tabs.spec.tsx,Tabs.tsx',
  files: {
    'package.json': `{
  "name": "fast-check-react-playground",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "vitest"
  },
  "dependencies": {
    "react": "^19.3.1",
    "react-dom": "^19.3.1"
  },
  "devDependencies": {
    "@testing-library/dom": "^10.4.2",
    "@testing-library/react": "^16.3.3",
    "@testing-library/user-event": "^14.6.15",
    "fast-check": "^5.0.1",
    "happy-dom": "^21.0.4",
    "vitest": "^5.1.2"
  },
  "stackblitz": {
    "installDependencies": true,
    "startCommand": "npx vitest --watch --reporter=verbose"
  }
}
`,
    'Tabs.spec.tsx': `import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Tabs } from './Tabs';

describe('Tabs', () => {
  it('should always have exactly one selected tab', async () => {
    await fc.assert(
      fc.property(
        fc.uniqueArray(fc.string(), { minLength: 1 }),
        fc.array(fc.constantFrom('{ArrowLeft}', '{ArrowRight}')),
        async (labels, keys) => {
          // Arrange
          const user = userEvent.setup({ delay: null });
          render(<Tabs labels={labels} />);
          await user.tab();

          // Act
          for (const key of keys) {
            await user.keyboard(key);
          }

          // Assert
          expect(screen.queryAllByRole('tab', { selected: true })).toHaveLength(1);
        },
      ),
      { plugins: [fc.afterEach(cleanup)] },
    );
  });
});
`,
    'Tabs.tsx': `import { useState, type KeyboardEvent } from 'react';

export function Tabs({ labels }: { labels: string[] }) {
  const [selected, setSelected] = useState(0);
  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowRight') setSelected((selected + 1) % labels.length);
    if (event.key === 'ArrowLeft') setSelected((selected - 1 + labels.length) % labels.length);
    // Bug: comment the line above and uncomment the line below, fast-check reports the failing key presses
    // if (event.key === 'ArrowLeft') setSelected((selected - 1) % labels.length);
  };
  return (
    <div role="tablist" onKeyDown={handleKeyDown}>
      {labels.map((label, index) => (
        <button key={label} role="tab" aria-selected={index === selected} tabIndex={index === selected ? 0 : -1}>
          {label}
        </button>
      ))}
    </div>
  );
}
`,
    'vitest.config.ts': `import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // happy-dom rather than jsdom: jsdom does not load in StackBlitz WebContainers
    environment: 'happy-dom',
    // The property renders the component a hundred times or more: allow more than 5s in WebContainers
    testTimeout: 60_000,
  },
});
`,
  },
};
