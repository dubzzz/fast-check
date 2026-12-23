---
sidebar_position: 1
slug: /guides/frameworks/react/
sidebar_label: React
description: Test React components with fast-check and Testing Library, from arbitrary props to sequences of user interactions and out-of-order async responses.
---

# Testing React apps

A typical component test renders one hand-picked set of props and replays one scripted interaction. A property-based test renders the component with many generated inputs, drives it with generated interactions, and reports the smallest case that breaks it.

## Why

Property-based testing pays off on components because the bugs that reach production are rarely on the happy path:

- **Crashes on unexpected props** — empty strings, stray spaces, unicode or very long values reaching code written with "real" data in mind.
- **Broken invariants after interactions** — a state that no sequence of clicks and key presses should reach, but one does.
- **Race conditions** — async calls resolving in an order the component did not expect, older responses overwriting newer state.

## Setup

```bash npm2yarn
npm install --save-dev fast-check vitest jsdom @testing-library/react @testing-library/dom @testing-library/user-event
```

The recipes run with Vitest in a jsdom environment:

```ts title="vitest.config.ts"
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
  },
});
```

:::warning[Clean up between runs, not between tests]
Testing Library's automatic cleanup runs after each test, but a property executes its predicate a hundred times within a single test. Without cleaning up between runs, the second run already finds two components in the document (`Found multiple elements with the role "img"`), and the leftovers make shrinking report a meaningless counterexample.
:::

Hand Testing Library's `cleanup` to the [`afterEach` plugin](/docs/reference/configuration/plugins/life-cycle/) of fast-check. The recipes below pass `{ plugins: [fc.afterEach(cleanup)] }` to each `fc.assert`. Alternatively, install it once for every property from a file listed in the `setupFiles` of Vitest:

```ts title="vitest.setup.ts"
import * as fc from 'fast-check';
import { cleanup } from '@testing-library/react';

fc.installGlobalPlugin(fc.afterEach(cleanup));
```

:::tip[With @fast-check/vitest]
`it.prop` from [`@fast-check/vitest`](/docs/get-started/setting-up-your-test-environment/property-based-testing-with-vitest/) replays the `beforeEach` and `afterEach` hooks of Vitest around every run. A regular `afterEach(cleanup)`, or the automatic cleanup of Testing Library when Vitest globals are enabled, is then enough.
:::

## Recipes

### Rendering never crashes, whatever the props

This avatar works for "Ada Lovelace", and probably for every name you would think of writing in a test:

```tsx title="Avatar.tsx"
export function Avatar({ fullName }: { fullName: string }) {
  const initials = fullName
    .split(' ')
    .map((word) => word[0].toUpperCase())
    .join('');
  return (
    <span role="img" aria-label={fullName}>
      {initials}
    </span>
  );
}
```

Instead of listing names, the property asks for any string:

```tsx title="Avatar.spec.tsx"
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { cleanup, render, screen } from '@testing-library/react';
import { Avatar } from './Avatar';

describe('Avatar', () => {
  it('should render an avatar labelled with any full name', async () => {
    await fc.assert(
      fc.property(fc.string(), (fullName) => {
        // Act
        render(<Avatar fullName={fullName} />);

        // Assert
        expect(screen.getByRole('img').getAttribute('aria-label')).toBe(fullName);
      }),
      { plugins: [fc.afterEach(cleanup)] },
    );
  });
});
```

It fails within a few runs:

```txt
Error: Property failed after 3 tests
{ seed: 1584224314, path: "2", endOnFailure: true }
Counterexample: [""]
Shrunk 0 time(s)

Caused by: TypeError: Cannot read properties of undefined (reading 'toUpperCase')
```

An empty name splits into `[""]` and `""[0]` is `undefined`. Leading, trailing and double spaces, common in form inputs, crash the same way. Skip the empty words:

```diff
   const initials = fullName
     .split(' ')
+    .filter((word) => word !== '')
     .map((word) => word[0].toUpperCase())
     .join('');
```

### Any sequence of key presses keeps exactly one tab selected

Tabs driven by the keyboard: arrow keys move the selection and wrap around at both ends. To keep the example short, it leaves out moving the focus to the selected tab, which an accessible implementation also needs.

```tsx title="Tabs.tsx"
import { useState, type KeyboardEvent } from 'react';

export function Tabs({ labels }: { labels: string[] }) {
  const [selected, setSelected] = useState(0);
  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowRight') setSelected((selected + 1) % labels.length);
    if (event.key === 'ArrowLeft') setSelected((selected - 1) % labels.length);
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
```

Whatever the tabs and whatever the user presses, one tab and only one should be selected. The property generates both and replays the key presses with user-event:

```tsx title="Tabs.spec.tsx"
import { describe, it, expect } from 'vitest';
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
```

fast-check reports:

```txt
Error: Property failed after 3 tests
{ seed: 1416039539, path: "2:2:3:2:3:4:3:5:4:4:6:0:1:2", endOnFailure: true }
Counterexample: [[""," "],["{ArrowLeft}"]]
Shrunk 13 time(s)

Caused by: AssertionError: expected [] to have a length of 1 but got +0
```

Two tabs, one press on the left arrow: in JavaScript `(0 - 1) % 2` is `-1`, not `1`, so no tab is selected anymore. The labels do not matter: fast-check shrank them to the simplest distinct strings. Keep the index positive before taking the remainder:

```diff
-    if (event.key === 'ArrowLeft') setSelected((selected - 1) % labels.length);
+    if (event.key === 'ArrowLeft') setSelected((selected - 1 + labels.length) % labels.length);
```

:::tip[Keep runs fast]
By default, user-event awaits a `setTimeout` between actions. `userEvent.setup({ delay: null })` skips it, which halves the duration of this property. When the logic under test is pure, like the index arithmetic above, extracting it into a function and testing it without rendering is faster still.
:::

### Results always match the latest query

A search box fetching suggestions on every keystroke, with the search function injected as a prop:

```tsx title="SearchBox.tsx"
import { useEffect, useState } from 'react';

type Props = { search: (query: string) => Promise<string[]> };

export function SearchBox({ search }: Props) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<string[]>([]);

  useEffect(() => {
    search(query).then(setResults);
  }, [query, search]);

  return (
    <>
      <input type="search" aria-label="Search" value={query} onChange={(event) => setQuery(event.target.value)} />
      <ul>
        {results.map((result) => (
          <li key={result}>{result}</li>
        ))}
      </ul>
    </>
  );
}
```

In a real browser, responses come back in any order. [`fc.scheduler`](/docs/reference/arbitraries/others/#scheduler) makes that order part of the generated input: calls wrapped with `s.scheduleFunction` start right away but only resolve when the scheduler releases them, in an order chosen by fast-check and shrunk on failure.

```tsx title="SearchBox.spec.tsx"
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SearchBox } from './SearchBox';

describe('SearchBox', () => {
  it('should only show results matching the current query', async () => {
    await fc.assert(
      fc.property(
        fc.uniqueArray(fc.string()),
        fc.string({ minLength: 1 }), // user.type rejects empty text
        fc.scheduler({ act }),
        async (items, query, s) => {
          // Arrange
          const user = userEvent.setup({ delay: null });
          const search = s.scheduleFunction(async (text: string) => items.filter((item) => item.includes(text)));
          render(<SearchBox search={search} />);

          // Act
          await user.type(screen.getByRole('searchbox'), escapeKeys(query));
          await s.waitIdle();

          // Assert
          for (const result of screen.queryAllByRole('listitem')) {
            expect(result.textContent).toContain(query);
          }
        },
      ),
      { plugins: [fc.afterEach(cleanup)] },
    );
  });
});

// Helpers

function escapeKeys(text: string): string {
  return text.replace(/[{[]/g, '$&$&'); // user-event reads "{" and "[" as special keys
}
```

:::warning[Pass act to the scheduler]
`fc.scheduler({ act })` resolves each scheduled call within React's `act`, so the resulting state updates are applied before the next step. Without it, the assertions read the DOM before React updates it, and this property passes on the buggy component.
:::

fast-check reports the order of resolution it used:

```txt
Error: Property failed after 7 tests
{ seed: -1387553427, path: "6:1:0:0:0:1:1:1", endOnFailure: true }
Counterexample: [[""]," ",schedulerFor()`
-> [task${2}] function::(" ") resolved with value []
-> [task${1}] function::("") resolved with value [""]`]
Shrunk 7 time(s)

Caused by: AssertionError: expected '' to contain ' '
```

The only item is `""` and the user typed `" "`. The search for `" "` resolved first, then the initial search for `""` resolved and replaced the list with outdated results. Ignore the responses of effects that have already been cleaned up:

```diff
   useEffect(() => {
-    search(query).then(setResults);
+    let ignore = false;
+    search(query).then((results) => {
+      if (!ignore) setResults(results);
+    });
+    return () => {
+      ignore = true;
+    };
   }, [query, search]);
```

Here the network is stubbed by injecting `search`. For components calling `fetch` directly, see [MSW](/docs/guides/frameworks/msw/).

## Playground

This playground runs the recipe [Any sequence of key presses keeps exactly one tab selected](#any-sequence-of-key-presses-keeps-exactly-one-tab-selected) in your browser, with happy-dom in place of jsdom, which does not load in StackBlitz. Click "Run project": the test passes as is. Then follow the `Bug:` comment in `Tabs.tsx` to bring back the negative index and watch fast-check report the key presses that leave no tab selected.

import Playground from './_playgrounds/Playground';
import { reactPlayground } from './_playgrounds/react.mjs';

<Playground {...reactPlayground} />

## In the wild

Most of these projects predate fast-check v5 and still use `fc.asyncProperty`, which `fc.property` now covers.

- [fast-check examples](https://github.com/dubzzz/fast-check/tree/main/examples/005-race) — autocomplete fields, a user profile page and a todo list checked against out-of-order API responses with `fc.scheduler`, including a model-based run.
- [Rocket.Chat](https://github.com/RocketChat/Rocket.Chat/blob/develop/packages/gazzodown-alt/src/renderComposerMarkup.spec.tsx) — renders generated message markup with React components and checks the rendered text reproduces the source character for character.
- [UsTaxes](https://github.com/ustaxes/UsTaxes/blob/master/src/tests/MultipleYears.test.tsx) — renders the tax forms for arbitrary tax years and saved states, switches the active year and checks the form follows, cleaning up after each run.
- [Determined](https://github.com/determined-ai/determined/blob/main/webui/react/src/hooks/useTypedParams.test.tsx) — feeds arbitrary typed values to a hook syncing state with the URL search parameters, and checks they are parsed back and only real changes navigate.
- [slate-yjs](https://github.com/slate-yjs/slate-yjs/blob/main/packages/react/test/fuzz/overlay.fuzz.test.tsx) — replays random sequences of collaborative edits and delayed sync messages, then checks the rendered remote cursor overlay.
- [Sanity](https://github.com/sanity-io/sanity/blob/main/packages/sanity/src/core/form/inputs/PortableText/__tests__/syncFuzz/PortableTextSync.fuzz.test.tsx) — sends random sequences of local and remote edits to the Portable Text input and checks the editor, the form and the server end up with the same value.

## Going further

- [Race conditions](/docs/guides/race-conditions/) — the full scheduler API, including `scheduleSequence` to interleave user actions with responses.
- [Detect race conditions](/docs/guides/detect-race-conditions/) — a step-by-step tutorial on the scheduler.
- [Model-based testing](/docs/guides/model-based-testing/) — `fc.commands` and [`fc.scheduledModelRun`](/docs/api/functions/scheduledModelRun) for long interaction scenarios checked against a model.
- [MSW](/docs/guides/frameworks/msw/) — generated responses, error statuses and response order for components calling `fetch`.
