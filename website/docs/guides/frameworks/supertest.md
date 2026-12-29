---
sidebar_position: 4
slug: /guides/frameworks/supertest/
sidebar_label: supertest
description: Send generated sequences of requests and concurrent requests to an in-process server with supertest and fast-check, and get the minimal scenario that breaks your API.
---

# Testing HTTP APIs with supertest

[supertest](https://github.com/ladjs/supertest) sends real HTTP requests to a server running in the same process: no deployment, no port to manage, around a millisecond per request. That is cheap enough to send hundreds of requests per property. fast-check then chooses which requests to send, in which order, and how concurrent requests interleave. The bugs that only show up after a precise sequence or timing get found, then shrunk to a minimal scenario.

For properties about a single request, such as never answering 500 or reading back what was posted, see [Testing Express apps](/docs/guides/frameworks/express/). This page covers what happens across requests.

## Why

Each request can look right on its own while the API is broken:

- **State drifting over a sequence of requests**: ids reused after a delete, updates applied to deleted resources, listings out of sync with the resources.
- **Races between concurrent requests**: two handlers read the same data before either writes, and both succeed where only one should.
- **Implementations that must agree**: the same HTTP contract served by several frameworks, or before and after a migration.

## Setup

```bash npm2yarn
npm install --save-dev fast-check vitest supertest @types/supertest
```

The recipes use Express 5. Each run builds a fresh app from a factory that owns its state, so runs cannot leak into each other and a failure replays the same way every time.

## Recipes

### Any sequence of requests keeps the resource consistent

A CRUD resource backed by an in-memory store:

```ts title="items.ts"
import express from 'express';

type Item = { id: string; title: string };

export function createApp() {
  const items = new Map<string, Item>();
  const app = express();
  app.use(express.json());

  app.get('/items', (req, res) => {
    res.json([...items.values()]);
  });
  app.post('/items', (req, res) => {
    const item = { id: String(items.size + 1), title: req.body.title };
    items.set(item.id, item);
    res.status(201).json(item);
  });
  app.put('/items/:id', (req, res) => {
    const item = items.get(req.params.id);
    if (item === undefined) {
      res.sendStatus(404);
      return;
    }
    item.title = req.body.title;
    res.json(item);
  });
  app.delete('/items/:id', (req, res) => {
    res.sendStatus(items.delete(req.params.id) ? 204 : 404);
  });
  return app;
}
```

Each endpoint works when tested on its own. [Model-based testing](/docs/guides/model-based-testing/) sends arbitrary sequences of requests instead, and compares the responses with a model: here, the list of items the API should hold. Each command sends one request, checks the response against the model, then updates the model. Commands target items by index rather than by id, so they always hit an item that exists when they run, and `toString` reports the request actually sent.

```ts title="items.commands.ts"
import { expect } from 'vitest';
import * as fc from 'fast-check';
import type { Agent } from 'supertest';

type Model = { items: { id: string; title: string }[] };
type ItemsCommand = fc.AsyncCommand<Model, Agent>;

const createItem = (title: string): ItemsCommand => ({
  check: () => true,
  run: async (model, api) => {
    const response = await api.post('/items').send({ title }).expect(201);
    model.items.push({ id: response.body.id, title });
  },
  toString: () => `POST /items ${JSON.stringify({ title })}`,
});

const updateItem = (index: number, title: string): ItemsCommand => {
  let url = '';
  return {
    check: (model) => model.items.length > 0,
    run: async (model, api) => {
      const item = model.items[index % model.items.length];
      url = `/items/${item.id}`;
      await api.put(url).send({ title }).expect(200);
      item.title = title;
    },
    toString: () => `PUT ${url} ${JSON.stringify({ title })}`,
  };
};

const deleteItem = (index: number): ItemsCommand => {
  let url = '';
  return {
    check: (model) => model.items.length > 0,
    run: async (model, api) => {
      const [item] = model.items.splice(index % model.items.length, 1);
      url = `/items/${item.id}`;
      await api.delete(url).expect(204);
    },
    toString: () => `DELETE ${url}`,
  };
};

const listItems = (): ItemsCommand => ({
  check: () => true,
  run: async (model, api) => {
    const response = await api.get('/items').expect(200);
    expect(response.body).toEqual(model.items);
  },
  toString: () => 'GET /items',
});

export const itemsCommands = [
  fc.string().map((title) => createItem(title)),
  fc.tuple(fc.nat(), fc.string()).map(([index, title]) => updateItem(index, title)),
  fc.nat().map((index) => deleteItem(index)),
  fc.constant(listItems()),
];
```

The property runs the generated commands with `fc.asyncModelRun`, against a fresh app and an empty model every time:

```ts title="items.spec.ts"
import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import request from 'supertest';
import { createApp } from './items';
import { itemsCommands } from './items.commands';

describe('/items', () => {
  it('should behave like a list whatever the sequence of requests', async () => {
    await fc.assert(
      fc.property(fc.commands(itemsCommands, { size: '+1' }), async (cmds) => {
        const setup = () => ({ model: { items: [] }, real: request(createApp()) });
        await fc.asyncModelRun(setup, cmds);
      }),
      { numRuns: 20 },
    );
  });
});
```

:::info[Longer scenarios, fewer runs]
State bugs need several requests in the right order. `size: '+1'` lets `fc.commands` generate scenarios of up to a hundred requests instead of ten, and `numRuns: 20` keeps the property around a second. With the defaults, the bug below was only found in about half of our attempts.
:::

fast-check reports the shortest scenario it could find:

```txt
Error: Property failed after 2 tests
{ seed: 819695188, path: "1:3:8:8", endOnFailure: true }
Counterexample: [POST /items {"title":""},POST /items {"title":""},DELETE /items/1,POST /items {"title":""},GET /items /*replayPath="BBBQqEJJ:qC"*/]
Shrunk 3 time(s)

Caused by: AssertionError: expected [ { id: '2', title: '' } ] to deeply equal [ { id: '2', title: '' }, …(1) ]
```

Create two items, delete the first one, create a third: `items.size + 1` is `2` again, and the new item silently replaces the second one. The listing returns one item where the model expects two. Generate ids that cannot collide:

```diff
-    const item = { id: String(items.size + 1), title: req.body.title };
+    const item = { id: crypto.randomUUID(), title: req.body.title };
```

### Concurrent requests never break an invariant

Account creation refuses usernames already taken:

```ts title="accounts.ts"
import express from 'express';

type Account = { username: string };

export function createApp(accounts: AccountStore) {
  const app = express();
  app.use(express.json());
  app.post('/accounts', async (req, res) => {
    const { username } = req.body;
    if ((await accounts.findByUsername(username)) !== undefined) {
      res.status(409).json({ error: 'Username already taken' });
      return;
    }
    await accounts.insert({ username });
    res.status(201).json({ username });
  });
  return app;
}

export function createAccountStore() {
  const accounts: Account[] = [];
  return {
    findByUsername: async (username: string) => accounts.find((account) => account.username === username),
    insert: async (account: Account) => {
      accounts.push(account);
    },
  };
}

export type AccountStore = ReturnType<typeof createAccountStore>;
```

Requests sent one after the other cannot create a duplicate, concurrent ones can. With [`fc.scheduler`](/docs/reference/arbitraries/others/#scheduler), the order in which the calls to the store run becomes part of the generated input. The test wraps each store function so that a call only runs once the scheduler releases it, like a query waiting for the database. The usernames come from a pool of two names, so that requests collide often.

With `s.scheduleFunction`, calls would start right away and only their results would be delayed: all the lookups would run before any insert, and fast-check would never try a lookup running after an insert. See [scheduling a call to a mocked server](/docs/guides/race-conditions/#scheduling-a-call-to-a-mocked-server).

```ts title="accounts.spec.ts"
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import request from 'supertest';
import { createApp, createAccountStore } from './accounts';

describe('POST /accounts', () => {
  it('should never create two accounts with the same username', async () => {
    await fc.assert(
      fc.property(fc.scheduler(), fc.array(fc.constantFrom('alice', 'bob')), async (s, usernames) => {
        // Arrange
        const store = createAccountStore();
        const app = createApp({
          findByUsername: scheduleCall(s, store.findByUsername),
          insert: scheduleCall(s, store.insert),
        });

        // Act
        const responses = Promise.all(usernames.map((username) => request(app).post('/accounts').send({ username })));
        await waitForPendingCalls(s, usernames.length);
        const results = await s.waitFor(responses);

        // Assert
        const created = results.filter((response) => response.status === 201).map((response) => response.body.username);
        expect(created).toEqual([...new Set(created)]);
      }),
    );
  });
});

// Helpers

// The call only reaches the store when the scheduler decides, like a query waiting for the database
function scheduleCall<Args extends unknown[], T>(s: fc.Scheduler, f: (...args: Args) => Promise<T>) {
  return (...args: Args) => s.schedule(Promise.resolve(), f.name).then(() => f(...args));
}

// Requests reach the server over real sockets, on later turns of the event loop: wait for all of them
async function waitForPendingCalls(s: fc.Scheduler, count: number): Promise<void> {
  while (s.report().filter((task) => task.status === 'pending').length < count) {
    await new Promise((resolve) => setImmediate(resolve));
  }
}
```

:::warning[Wait for every request to reach the server]
`s.waitFor` releases pending calls after a few microtasks, while supertest requests reach the server one by one, on later turns of the event loop. Without `waitForPendingCalls`, the first request completes before the second arrives, and this property passes on the buggy code. The helper waits until each request has called the store once: if some requests are answered without calling it, such as validation failures, do not count them.
:::

fast-check reports the order in which it released the calls:

```txt
Error: Property failed after 1 tests
{ seed: -1486606269, path: "0:2:0:3:0:5", endOnFailure: true }
Counterexample: [schedulerFor()`
-> [task${2}] promise::findByUsername resolved
-> [task${1}] promise::findByUsername resolved
-> [task${3}] promise::insert resolved
-> [task${4}] promise::insert resolved`,["bob","bob"]]
Shrunk 5 time(s)

Caused by: AssertionError: expected [ 'bob', 'bob' ] to deeply equal [ 'bob' ]
```

Two requests for `bob`: both lookups ran before either insert, so both created the account. Checking then inserting is not atomic. Let the store enforce uniqueness in a single step, as a unique index does in a database, and answer 409 when it refuses the insert:

```diff
     insert: async (account: Account) => {
+      if (accounts.some((other) => other.username === account.username)) {
+        return false; // like a unique index rejecting the row
+      }
       accounts.push(account);
+      return true;
     },
```

```diff
-    await accounts.insert({ username });
+    if (!(await accounts.insert({ username }))) {
+      res.status(409).json({ error: 'Username already taken' });
+      return;
+    }
     res.status(201).json({ username });
```

### The same property against any server

The commands of the first recipe only speak HTTP: they do not care which framework serves `/items`. supertest accepts a request listener or an `http.Server`, so the same model-based test can check that two implementations agree, for instance while migrating from one framework to another. Here, `servers.ts` (not shown) implements `/items` with `node:http`, Koa, Hono and Fastify:

```ts title="items.servers.spec.ts"
import { createServer } from 'node:http';
import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import request from 'supertest';
import { getRequestListener } from '@hono/node-server';
import { itemsCommands } from './items.commands';
import { createFastifyApp, createHonoApp, createKoaApp, createNodeHandler } from './servers';

const servers = {
  'node:http': async () => request(createServer(createNodeHandler())),
  Koa: async () => request(createKoaApp().callback()),
  Hono: async () => request(getRequestListener(createHonoApp().fetch)),
  Fastify: async () => {
    const app = createFastifyApp();
    await app.ready();
    return request(app.server);
  },
};

describe.each(Object.entries(servers))('/items on %s', (_name, connect) => {
  it('should behave like a list whatever the sequence of requests', async () => {
    await fc.assert(
      fc.property(fc.commands(itemsCommands, { size: '+1' }), async (cmds) => {
        const setup = async () => ({ model: { items: [] }, real: await connect() });
        await fc.asyncModelRun(setup, cmds);
      }),
      { numRuns: 20 },
    );
  });
});
```

- **Koa** exposes its request listener with `app.callback()`.
- **Hono** implements the Fetch API: `getRequestListener` from `@hono/node-server` turns `app.fetch` into a Node.js request listener. Without supertest, `app.request()` sends requests to the app directly.
- **Fastify** must be ready before supertest uses its underlying `app.server`. `fc.asyncModelRun` accepts the asynchronous setup this requires.

## Playground

This playground runs the recipe [Any sequence of requests keeps the resource consistent](#any-sequence-of-requests-keeps-the-resource-consistent) in your browser, reduced to three commands: create, delete and list. Requests are slower in the browser, so it runs 10 scenarios instead of 20. Click "Run project": the test passes as is. Follow the `Bug:` comment in `items.ts` to reuse ids after a delete, and fast-check reports the shortest sequence of requests that breaks the listing.

import Playground from './_playgrounds/Playground';
import { supertestPlayground } from './_playgrounds/supertest.mjs';

<Playground {...supertestPlayground} />

## In the wild

These projects run fast-check v4 and its `fc.asyncProperty`, which `fc.property` covers since v5.

- [evenfire](https://github.com/evenfire-ai/evenfire/blob/main/control-api/test/sessionCatalog.model.realPostgres.integration.test.ts) — runs random sequences of API calls through supertest against a real PostgreSQL with `fc.commands` and `fc.asyncModelRun`. Some commands send two requests concurrently, with `fc.scheduler` ordering their asynchronous steps, and the outcome must match some sequential order of the two operations.
- [mail-hub](https://github.com/ydddp/mail-hub/blob/master/tests/properties/http-auth-and-security.prop.test.ts) — fires concurrent requests at a Hono app with `app.request` and checks a daily quota lets exactly the allowed number of requests through and answers 429 to the others.
- [mikrotik-manager](https://github.com/2GT-Media-Group-LLC/mikrotik-manager/blob/main/backend/src/routes/__tests__/deviceIdSpelling.fuzz.pg.test.ts) — requests a device of another site through supertest, under generated spellings of its id such as encoded characters, leading zeros or look-alike digits, and checks none of them gets past the authorization check.

## Going further

- [Model-based testing](/docs/guides/model-based-testing/) — more on [`fc.commands`](/docs/api/functions/commands), replaying a failing scenario with its `replayPath`, and [`fc.scheduledModelRun`](/docs/api/functions/scheduledModelRun) to run commands through a scheduler.
- [Race conditions](/docs/guides/race-conditions/) — the full scheduler API.
- [Testing Express apps](/docs/guides/frameworks/express/) — properties on a single request: arbitrary payloads, malformed bodies, round-trips and pagination.
- [MSW](/docs/guides/frameworks/msw/) — when the server under test calls other APIs, stub them with generated responses.
- [Time limits](/docs/reference/configuration/plugins/time-limits/) — cap the time spent by properties sending many requests.
