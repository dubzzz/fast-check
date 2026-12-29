---
sidebar_position: 2
slug: /guides/frameworks/msw/
sidebar_label: MSW
description: Let fast-check drive Mock Service Worker handlers to test API clients against every payload, failure and response order the server may produce.
---

# Testing with MSW

[Mock Service Worker](https://mswjs.io/) (MSW) intercepts requests at the network level, so tests decide what the server answers and when. Most suites feed it a handful of hand-written fixtures: one happy payload, one 500, maybe an empty list. They only cover the responses someone thought of.

Let fast-check pick the responses instead. The stubbed server then sends any payload the API contract allows, any error status, bodies that are not JSON, network failures, and answers in any order. When the client breaks, fast-check shrinks the failure down to the smallest response, or the shortest sequence of responses, that breaks it.

This page covers code that calls HTTP APIs: API clients, data-fetching helpers, caches, search-as-you-type logic. It runs in Node with `setupServer` and works the same with MSW 2.x and 3.x.

## Why

- **Unexpected payloads** — empty collections, short or empty pages, strings and numbers nobody writes in fixtures.
- **Unexpected failures** — any 4xx or 5xx status, an HTML error page instead of JSON, a dropped connection.
- **Unexpected timing** — responses coming back in a different order than the requests went out.

## Setup

```bash npm2yarn
npm install --save-dev fast-check msw vitest
```

Each test file below starts with the same preamble: one MSW server, started before the tests and closed after them.

```ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';

const server = setupServer();
beforeAll(() => server.listen());
afterAll(() => server.close());

// Handlers added with server.use(...) belong to one run: drop them before the next one
const resetHandlers = fc.afterEach(() => server.resetHandlers());
```

:::warning[Reset handlers between runs, not only between tests]
A property executes its predicate a hundred times within a single test, plus the runs needed to shrink a failure. The usual `afterEach(() => server.resetHandlers())` of the test runner only fires once they are all over. As `server.use` prepends handlers, they pile up run after run. The latest one usually answers, so everything looks fine, until a request the current run does not handle falls through to a handler left by a previous run and gets its data.
:::

The recipes pass `resetHandlers`, an [`afterEach` plugin](/docs/reference/configuration/plugins/life-cycle/), to every `fc.assert` that calls `server.use`. Wrapping the predicate with `server.boundary(...)` works too: handlers added inside the boundary do not outlive it.

:::tip[With @fast-check/vitest]
`it.prop` from [`@fast-check/vitest`](/docs/get-started/setting-up-your-test-environment/property-based-testing-with-vitest/) replays the `beforeEach` and `afterEach` hooks of Vitest around every run. The `afterEach(() => server.resetHandlers())` recommended by MSW is then enough.
:::

## Recipes

### Every page gets fetched

This client reads a cursor-paginated endpoint. It saves one request at the end by treating a short page as the last one:

```ts title="todos.ts"
export type Todo = { id: string; title: string };
type Page = { items: Todo[]; nextCursor: string | null };

const limit = 20;

export async function fetchAllTodos(): Promise<Todo[]> {
  const todos: Todo[] = [];
  let cursor: string | null = null;
  do {
    const url = new URL('https://api.example.com/todos');
    url.searchParams.set('limit', String(limit));
    if (cursor !== null) url.searchParams.set('cursor', cursor);
    const page: Page = await fetch(url).then((response) => response.json());
    todos.push(...page.items);
    // A short page is the last one: save a round-trip
    cursor = page.items.length < limit ? null : page.nextCursor;
  } while (cursor !== null);
  return todos;
}
```

Fixtures usually serve full pages followed by a shorter last one, and this client passes them. But many APIs only promise at most `limit` items per page and may send short, or even empty, pages before the end, for instance when they filter after paginating. Let fast-check decide how the server splits the data:

```ts title="todos.spec.ts"
import { fetchAllTodos } from './todos';

describe('fetchAllTodos', () => {
  it('should return every todo however the server splits them into pages', async () => {
    await fc.assert(
      fc.property(fc.array(fc.array(todoArb, { maxLength: 20 }), { minLength: 1 }), async (pages) => {
        // Arrange
        server.use(
          http.get('https://api.example.com/todos', ({ request }) => {
            const index = Number(new URL(request.url).searchParams.get('cursor') ?? '0');
            const nextCursor = index + 1 < pages.length ? String(index + 1) : null;
            return HttpResponse.json({ items: pages[index], nextCursor });
          }),
        );

        // Act
        const todos = await fetchAllTodos();

        // Assert
        expect(todos).toEqual(pages.flat());
      }),
      { plugins: [resetHandlers] },
    );
  });
});

// Helpers

const todoArb = fc.record({ id: fc.uuid(), title: fc.string() });
```

The `maxLength: 20` is part of the contract: it mirrors the `limit` sent by the client. The property fails on its first run:

```txt
Error: Property failed after 1 tests
{ seed: 817498244, path: "0:1:0:0:1:2:1:1:2:2:2:2:2", endOnFailure: true }
Counterexample: [[[],[{"id":"00000000-0000-1000-8000-000000000000","title":""}]]]
Shrunk 12 time(s)

Caused by: AssertionError: expected [] to deeply equal [ { …(2) } ]
```

An empty first page, then a single todo: the client stopped after the first page and returned nothing. Only `nextCursor` says whether more data is coming:

```diff
     todos.push(...page.items);
-    // A short page is the last one: save a round-trip
-    cursor = page.items.length < limit ? null : page.nextCursor;
+    cursor = page.nextCursor;
   } while (cursor !== null);
```

### Failures are reported, never leaked

This client promises a single kind of error to its callers: whether the request fails or the body cannot be read, it rejects with an `ApiError`. Checking that a readable body really is a user, with a schema for instance, is a separate concern.

```ts title="users.ts"
export type User = { id: string; name: string };

export class ApiError extends Error {}

export async function getUser(id: string): Promise<User> {
  const response = await fetch(`https://api.example.com/users/${encodeURIComponent(id)}`).catch(() => {
    throw new ApiError('Network error');
  });
  if (!response.ok) {
    throw new ApiError(`Request failed with status ${response.status}`);
  }
  return response.json().catch(() => {
    throw new ApiError('Malformed response body');
  });
}
```

The property generates descriptions of failures rather than `Response` objects, so counterexamples stay readable, and the handler turns them into responses:

```ts title="users.spec.ts"
import { ApiError, getUser } from './users';

describe('getUser', () => {
  it('should reject with an ApiError whenever the request fails or the body is not JSON', async () => {
    await fc.assert(
      fc.property(failureArb, async (failure) => {
        // Arrange
        server.use(
          http.get('https://api.example.com/users/:id', () =>
            failure.kind === 'network-error'
              ? HttpResponse.error()
              : new HttpResponse(failure.body, { status: failure.status }),
          ),
        );

        // Act
        const user = getUser('42');

        // Assert
        await expect(user).rejects.toBeInstanceOf(ApiError);
      }),
      { plugins: [resetHandlers] },
    );
  });
});

// Helpers

const failureArb = fc.oneof(
  // The connection fails
  fc.record({ kind: fc.constant('network-error') }),
  // Any error status, with a JSON or a plain text body
  fc.record({
    kind: fc.constant('http'),
    status: fc.integer({ min: 400, max: 599 }),
    body: fc.oneof(fc.json(), fc.string()),
  }),
  // A success status with a body that is not JSON (proxy, captive portal...)
  fc.record({
    kind: fc.constant('http'),
    status: fc.constant(200),
    body: fc.string().map((text) => `<html>${text}`),
  }),
);
```

Prefixing with `<html>` builds bodies that can never parse as JSON, without filtering anything out. Remove the `.catch` around `response.json()` and the property fails within a few runs with `Counterexample: [{"kind":"http","status":200,"body":"<html>"}]`: a `SyntaxError` reaches the caller instead of an `ApiError`.

### The latest request wins

A search box fires a request on every keystroke. Nothing guarantees that responses come back in the order the requests went out, yet the results on screen must match the latest query.

```ts title="search.ts"
export function createSearch(showResults: (results: string[]) => void): (query: string) => Promise<void> {
  return async (query) => {
    const url = new URL('https://api.example.com/search');
    url.searchParams.set('q', query);
    const results: string[] = await fetch(url).then((response) => response.json());
    showResults(results);
  };
}
```

The handler waits for the [scheduler](/docs/reference/arbitraries/others/#scheduler) before answering, so fast-check decides in which order responses arrive. Each answer is derived from its query, which makes stale results visible:

```ts title="search.spec.ts"
import { createSearch } from './search';

describe('createSearch', () => {
  it('should end up showing the results of the latest query', async () => {
    await fc.assert(
      fc.property(fc.scheduler(), fc.array(fc.string(), { minLength: 1 }), async (s, queries) => {
        // Arrange
        let shownResults: string[] = [];
        const search = createSearch((results) => (shownResults = results));
        server.use(
          http.get('https://api.example.com/search', async ({ request }) => {
            const query = new URL(request.url).searchParams.get('q');
            await s.schedule(Promise.resolve(), `answer for ${JSON.stringify(query)}`);
            return HttpResponse.json([`Result for ${query}`]);
          }),
        );

        // Act
        await s.waitFor(Promise.all(queries.map((query) => search(query))));

        // Assert
        expect(shownResults).toEqual([`Result for ${queries.at(-1)}`]);
      }),
      { plugins: [resetHandlers] },
    );
  });
});
```

`s.waitFor` releases the held answers one at a time, in an order chosen by fast-check, until every search is done. The labels given to `s.schedule` tell the story of the failure:

```txt
Error: Property failed after 1 tests
{ seed: 478436399, path: "0:1:0:0:1:2:1:1:2", endOnFailure: true }
Counterexample: [schedulerFor()`
-> [task${2}] promise::answer for " " resolved
-> [task${1}] promise::answer for "" resolved`,[""," "]]
Shrunk 8 time(s)

Caused by: AssertionError: expected [ 'Result for ' ] to deeply equal [ 'Result for  ' ]
```

The user searched for `""`, then for `" "`. The answer for `" "` came back first, then the stale answer for `""` overwrote it. Ignore the answers of outdated searches:

```diff
 export function createSearch(showResults: (results: string[]) => void): (query: string) => Promise<void> {
+  let latestSearchId = 0;
   return async (query) => {
+    const searchId = ++latestSearchId;
     const url = new URL('https://api.example.com/search');
     url.searchParams.set('q', query);
     const results: string[] = await fetch(url).then((response) => response.json());
-    showResults(results);
+    if (searchId === latestSearchId) {
+      showResults(results);
+    }
   };
 }
```

Aborting the previous request with an `AbortController` is the other classic fix, and it passes the same property.

:::tip[Hold any handler]
Awaiting `s.schedule(...)` inside a handler works for any endpoint, and the code under test does not need to know about fast-check. Use it to check caches, deduplication of concurrent requests or optimistic updates against every order of responses.
:::

## Playground

This playground runs the recipe [Every page gets fetched](#every-page-gets-fetched) in your browser, with MSW 3. Click "Run project": the test passes as is. Then follow the `Bug:` comment in `todos.ts` to bring back the short page shortcut and watch fast-check report the split into pages that loses todos. It imports from `msw/http` and calls the API over plain `http`, two changes StackBlitz requires (see the comment in `todos.spec.ts`).

import Playground from './_playgrounds/Playground';
import { mswPlayground } from './_playgrounds/msw.mjs';

<Playground {...mswPlayground} />

## In the wild

- [Cloudflare MCP server](https://github.com/cloudflare/mcp/blob/main/tests/rate-limit-properties.test.ts) — random workloads of concurrent requests against Cloudflare API endpoints stubbed with MSW that answer with rate limits, checking how requests are held back afterwards. Each property encodes a past regression, and every run starts with `server.resetHandlers()`.
- [Dara](https://github.com/causalens/dara/blob/master/packages/dara-core/tests/js/polling-model.spec.tsx) — model-based test generating mounts, unmounts, input changes, server answers and clock ticks against React and Recoil code. MSW handlers hold every request until a command releases it and derive each response from the request's input, so a value cached for the wrong input shows up.

## Going further

- [Race conditions](/docs/guides/race-conditions/) — the full API of the scheduler.
- [Detect race conditions](/docs/guides/detect-race-conditions/) — a step-by-step tutorial on finding races with fast-check.
- [Life-cycle plugins](/docs/reference/configuration/plugins/life-cycle/) — `beforeEach` and `afterEach` around every run.
- [React](/docs/guides/frameworks/react/) — components fetching data, with generated props and interactions.
- [Zod](/docs/guides/frameworks/zod/) — keep payload arbitraries in sync with the schemas describing the API.
