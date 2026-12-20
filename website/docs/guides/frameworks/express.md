---
sidebar_position: 3
slug: /guides/frameworks/express/
sidebar_label: Express
description: Test Express apps with fast-check and supertest, from arbitrary payloads and malformed bodies to round-trips and pagination.
---

# Testing Express apps

An HTTP handler turns an untrusted request into a response. Example-based tests send the two or three payloads their author had in mind, while clients send everything else. A property-based test describes the requests that may arrive, states what must hold for all of them, and lets fast-check search for the request that breaks it.

## Why

Property-based testing pays off on HTTP handlers because the bugs are in the requests nobody thought of sending:

- **Server errors on unexpected payloads**: a field holding a number, `null` or an array instead of a string, and the handler answers 500.
- **Request parsing issues**: malformed JSON, empty bodies or unexpected content types reaching code that assumes a parsed object.
- **Lossy round-trips**: what you `GET` is not exactly what you `POST`ed, because of some normalization or serialization step.
- **Object-as-dictionary bugs**: keys such as `__proto__` or `constructor` (fast-check biases generated strings towards them) or integer-like keys such as `"0"` behaving differently from other strings.
- **Pagination off-by-ones**: items skipped or repeated across pages, for some page sizes only.

## Setup

```bash npm2yarn
npm install --save-dev fast-check vitest supertest @types/supertest
```

The recipes target Express 5 and send requests with [supertest](https://github.com/ladjs/supertest), which runs the app on an ephemeral port without any server to manage.

One design decision makes everything else easy: build the app with a factory that owns its state. Each run of a property gets a fresh app, so runs cannot leak into each other and a failure replays the same way every time. Accepting the initial state as a parameter also lets tests arrange data without going through HTTP.

```ts title="app.ts"
import express from 'express';
import { randomUUID } from 'node:crypto';

export type User = { id: string; name: string; tags: string[] };

export function createApp(initialUsers: User[] = []) {
  const users = new Map(initialUsers.map((user) => [user.id, user]));
  const app = express();
  app.use(express.json());

  // Routes from the recipes below

  return app;
}
```

:::tip[Real database]
If the app talks to a real database, keep the factory and reset the data before each run with the [`beforeEach` plugin](/docs/reference/configuration/plugins/life-cycle/): `{ plugins: [fc.beforeEach(resetDatabase)] }`. It wraps every execution of the predicate, including the ones run while shrinking.
:::

The tests below share these imports:

```ts title="app.spec.ts"
import { describe, it, expect } from 'vitest';
import request from 'supertest';
import * as fc from 'fast-check';
import { createApp } from './app';
```

## Recipes

### Never answer with a server error

Whatever the client sends, a well-behaved endpoint answers with a 2xx or a 4xx: a 500 means it did not anticipate the request. This handler trusts the TypeScript type of `req.body` (`uniqueTags` is detailed in a later recipe):

```ts
app.post('/users', (req, res) => {
  const { name, tags = [] } = req.body as { name: string; tags?: string[] };
  if (!name) {
    res.status(400).json({ error: 'name is required' });
    return;
  }
  const user = { id: randomUUID(), name, tags: uniqueTags(tags) };
  users.set(user.id, user);
  res.status(201).json(user);
});
```

The property sends bodies shaped like a user, so they reach the field checks, but where each field can be missing or hold any JSON value:

```ts
describe('POST /users', () => {
  it('should never answer with a server error', async () => {
    await fc.assert(
      fc.property(fc.record({ name: fc.jsonValue(), tags: fc.jsonValue() }, { requiredKeys: [] }), async (body) => {
        // Arrange
        const app = createApp();

        // Act
        const response = await request(app).post('/users').send(body);

        // Assert
        expect(response.status).toBeLessThan(500);
      }),
    );
  });
});
```

It fails within a handful of runs:

```txt
Error: Property failed after 5 tests
{ seed: 1633832947, path: "4:1:1", endOnFailure: true }
Counterexample: [{"name":[],"tags":{}}]
Shrunk 2 time(s)

Caused by: AssertionError: expected 500 to be less than 500
```

An empty array is truthy, so it passes the `!name` check, and `{}` is not iterable, so `uniqueTags` throws. The `as` cast describes what the client should send, not what it sends. Check the shape instead, by hand or with a schema library:

```ts
app.post('/users', (req, res) => {
  const { name, tags = [] } = req.body;
  const validTags = Array.isArray(tags) && tags.every((tag) => typeof tag === 'string');
  if (typeof name !== 'string' || name === '' || !validTags) {
    res.status(400).json({ error: 'invalid user' });
    return;
  }
  const user = { id: randomUUID(), name, tags: uniqueTags(tags) };
  users.set(user.id, user);
  res.status(201).json(user);
});
```

:::tip[Reach the code behind validation]
Fully arbitrary values rarely make a valid user, so the code after the validation barely runs: none of the generated bodies above reached the `201` branch in our runs. Mix valid and arbitrary values per field to go deeper: roughly one run out of five then creates a user.

```ts
fc.record(
  { name: fc.oneof(fc.string(), fc.jsonValue()), tags: fc.oneof(fc.array(fc.string()), fc.jsonValue()) },
  { requiredKeys: [] },
);
```

:::

### Malformed bodies are client errors

Before any route runs, `express.json()` parses the body. When parsing fails, it forwards an error carrying a 4xx status to the error-handling middleware. A catch-all handler such as this one, registered with `app.use(errorHandler)` after the routes, turns all of them into 500s:

```ts
import type { ErrorRequestHandler } from 'express';

const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  res.status(500).json({ error: 'Internal Server Error' });
};
```

This time the property sends raw strings with a few content types:

```ts
describe('POST /users', () => {
  it('should answer malformed bodies with a client error', async () => {
    const contentTypeArb = fc.constantFrom('application/json', 'text/plain', 'application/x-www-form-urlencoded');
    await fc.assert(
      fc.property(contentTypeArb, fc.string(), async (contentType, rawBody) => {
        // Arrange
        const app = createApp();

        // Act
        const response = await request(app).post('/users').set('Content-Type', contentType).send(rawBody);

        // Assert
        expect(response.status).toBeGreaterThanOrEqual(400);
        expect(response.status).toBeLessThan(500);
      }),
    );
  });
});
```

```txt
Error: Property failed after 2 tests
{ seed: -747384035, path: "1:0:1:0:0:1", endOnFailure: true }
Counterexample: ["application/json"," "]
Shrunk 5 time(s)

Caused by: AssertionError: expected 500 to be less than 500
```

A single space is not valid JSON: `express.json()` rejects it with a 400 that the error handler rewrites into a 500. Errors raised by the body parser carry a `status` and an `expose: true` flag: forward them.

```ts
const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  // Errors from body-parser (malformed JSON, payload too large...) carry a 4xx status and expose: true
  const status = err.expose ? err.status : 500;
  res.status(status).json({ error: err.expose ? err.message : 'Internal Server Error' });
};
```

Run it again and the same property reports a second bug, with the counterexample `["application/x-www-form-urlencoded",""]`. Since Express 5, `req.body` stays `undefined` when no body parser handled the request, here an empty form submission, and destructuring it throws:

```diff
-  const { name, tags = [] } = req.body;
+  const { name, tags = [] } = req.body ?? {};
```

### What you POST is what you GET

The handler removes duplicated tags before storing the user. This helper looks fine, and passes any example-based test written with tags like `['express', 'testing']`:

```ts
function uniqueTags(tags: string[]): string[] {
  const seen: Record<string, true> = {};
  for (const tag of tags) seen[tag] = true;
  return Object.keys(seen);
}
```

Reading a user back is a plain lookup:

```ts
app.get('/users/:id', (req, res) => {
  const user = users.get(req.params.id);
  if (user === undefined) {
    res.status(404).json({ error: 'not found' });
    return;
  }
  res.json(user);
});
```

For any name and any list of distinct tags, it must return exactly what was sent:

```ts
describe('GET /users/:id', () => {
  it('should return the user as it was created', async () => {
    await fc.assert(
      fc.property(fc.string({ minLength: 1 }), fc.uniqueArray(fc.string()), async (name, tags) => {
        // Arrange
        const app = createApp();
        const created = await request(app).post('/users').send({ name, tags });

        // Act
        const response = await request(app).get(`/users/${created.body.id}`);

        // Assert
        expect(response.body).toEqual({ id: created.body.id, name, tags });
      }),
    );
  });
});
```

```txt
Error: Property failed after 15 tests
{ seed: -1479925667, path: "14:0:0:3:1:9:9", endOnFailure: true }
Counterexample: [" ",["","0"]]
Shrunk 6 time(s)

Caused by: AssertionError: expected { …(3) } to deeply equal { …(3) }

  {
    "id": "0cc7dc57-8f6c-43aa-b9e1-8da101c18925",
    "name": " ",
    "tags": [
-     "",
      "0",
+     "",
    ],
  }
```

Objects list integer-like keys first, whatever the insertion order, so `"0"` jumps ahead of `""`. On some seeds, fast-check reports `["__proto__"]` instead: assigning `true` to `seen.__proto__` does not create a key, so the tag is silently dropped. A `Set` keeps insertion order and treats every string the same:

```ts
function uniqueTags(tags: string[]): string[] {
  return [...new Set(tags)];
}
```

### Pagination returns every item exactly once

A classic offset-based listing:

```ts
app.get('/users', (req, res) => {
  const offset = Number(req.query.offset ?? 0);
  const limit = Number(req.query.limit ?? 20);
  const all = [...users.values()];
  const next = offset + limit < all.length ? offset + limit : null;
  res.json({ items: all.slice(offset, offset + limit), next });
});
```

Seed the app with any list of users through the factory, follow the pages with any page size, and the concatenation must be the original list:

```ts
import { describe, it, expect } from 'vitest';
import request from 'supertest';
import * as fc from 'fast-check';
import type { Express } from 'express';
import { createApp, type User } from './app';

describe('GET /users', () => {
  it('should return every user exactly once across pages', async () => {
    await fc.assert(
      fc.property(fc.uniqueArray(userArb, { selector: (u) => u.id }), fc.integer({ min: 1 }), async (users, limit) => {
        // Arrange
        const app = createApp(users);

        // Act
        const items = await fetchAllPages(app, limit);

        // Assert
        expect(items).toEqual(users);
      }),
    );
  });
});

// Helpers

const userArb = fc.record({ id: fc.uuid(), name: fc.string(), tags: fc.array(fc.string()) });

async function fetchAllPages(app: Express, limit: number): Promise<User[]> {
  const items: User[] = [];
  let offset: number | null = 0;
  while (offset !== null) {
    const response = await request(app).get('/users').query({ offset, limit });
    items.push(...response.body.items);
    // A cursor that does not move forward would make this loop run forever
    expect(response.body.next === null || response.body.next > offset).toBe(true);
    offset = response.body.next;
  }
  return items;
}
```

This implementation passes. Introduce an off-by-one in `next` or in the `slice` bounds and fast-check usually answers within a single run, with one or two users and a `limit` of 1.

## Playground

This playground runs the recipe [Never answer with a server error](#never-answer-with-a-server-error) in your browser, with supertest sending the generated bodies to the app. Click "Run project": the test passes as is. Then follow the `Bug:` comment in `app.ts` to bring back the naive `!name` check and watch fast-check report a body answered with a 500.

import Playground from './_playgrounds/Playground';
import { expressPlayground } from './_playgrounds/express.mjs';

<Playground {...expressPlayground} />

## In the wild

Most of these projects predate fast-check v5 and still use `fc.asyncProperty`, which `fc.property` now covers.

- [fuzz-rest-api](https://github.com/dubzzz/fuzz-rest-api/blob/master/test/fuzz.js) — sends generated payloads and path parameters to the endpoints of an Express REST API and expects no 500, which uncovers the SQL injections and the crash planted in it.
- [Unleash](https://github.com/Unleash/unleash/blob/main/src/lib/features/playground/playground.test.ts) — builds a fresh Express app for every run and checks with supertest that the playground endpoint echoes any valid request and answers 400 when a required field is missing.
- [Agent Development Kit for TypeScript](https://github.com/google/adk-js/blob/main/dev/test/server/agent_runtime_middleware_test.ts) — runs arbitrary mixes of concurrent requests (plain, streamed, throwing, `next(err)`) through an Express middleware and checks its start and end hooks stay balanced.
- [Middy](https://github.com/middyjs/middy/blob/main/packages/http-json-body-parser/index.fuzz.js) — fuzzes its HTTP middlewares for AWS Lambda, such as this JSON body parser, with arbitrary events and bodies: only the middleware's own errors may escape.
- [nest-api-example](https://github.com/leosuncin/nest-api-example/blob/master/src/auth/dto/register-user.dto.spec.ts) — checks the request DTOs of a NestJS API: generated valid payloads pass validation, wrongly typed or out-of-bounds fields are rejected.

## Going further

- [supertest](/docs/guides/frameworks/supertest/) — sequences of requests checked against a model, concurrent requests, and the same properties on Koa, Fastify, Hono or `node:http`.
- [MSW](/docs/guides/frameworks/msw/) — when handlers call third-party APIs, stub them with generated responses and failures.
- [Fuzzing](/docs/guides/fuzzing/) — run the never-500 properties for hours instead of a hundred runs.
- [Time limits](/docs/reference/configuration/plugins/time-limits/#interruptaftertimelimit) — cap the time spent by properties sending many requests.
