// Files of the StackBlitz playground embedded in ../supertest.md
// Tests pass as is: follow the comment flagged "Bug" in the sources to bring the bug back
export const supertestPlayground = {
  title: 'fast-check + supertest playground',
  openFile: 'items.spec.ts,items.ts',
  files: {
    'package.json': `{
  "name": "fast-check-supertest-playground",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "vitest"
  },
  "devDependencies": {
    "express": "^5.3.0",
    "fast-check": "^5.0.1",
    "supertest": "^7.3.2",
    "vitest": "^5.1.2"
  },
  "stackblitz": {
    "installDependencies": true,
    "startCommand": "npx vitest --watch --reporter=verbose"
  }
}
`,
    'items.spec.ts': `import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import request, { type Agent } from 'supertest';
import { createApp } from './items';

describe('/items', () => {
  it('should behave like a list whatever the sequence of requests', async () => {
    await fc.assert(
      fc.property(fc.commands(itemsCommands, { size: '+1' }), async (cmds) => {
        const setup = () => ({ model: { items: [] }, real: request(createApp()) });
        await fc.asyncModelRun(setup, cmds);
      }),
      { numRuns: 10 },
    );
  });
});

// Helpers

// Each command sends one request, checks the response against the model (the list of items the API should hold),
// then updates the model. Commands target items by index, so they always hit an item that exists.
type Model = { items: { id: string; title: string }[] };
type ItemsCommand = fc.AsyncCommand<Model, Agent>;

const createItem = (title: string): ItemsCommand => ({
  check: () => true,
  run: async (model, api) => {
    const response = await api.post('/items').send({ title }).expect(201);
    model.items.push({ id: response.body.id, title });
  },
  toString: () => \`POST /items \${JSON.stringify({ title })}\`,
});

const deleteItem = (index: number): ItemsCommand => {
  let url = '';
  return {
    check: (model) => model.items.length > 0,
    run: async (model, api) => {
      const [item] = model.items.splice(index % model.items.length, 1);
      url = \`/items/\${item.id}\`;
      await api.delete(url).expect(204);
    },
    toString: () => \`DELETE \${url}\`,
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

const itemsCommands = [
  fc.string().map((title) => createItem(title)),
  fc.nat().map((index) => deleteItem(index)),
  fc.constant(listItems()),
];
`,
    'items.ts': `import express from 'express';

type Item = { id: string; title: string };

export function createApp() {
  const items = new Map<string, Item>();
  const app = express();
  app.use(express.json());

  app.get('/items', (req, res) => {
    res.json([...items.values()]);
  });
  app.post('/items', (req, res) => {
    const item = { id: crypto.randomUUID(), title: req.body.title };
    // Bug: comment the line above and uncomment the line below, ids get reused after a delete
    // const item = { id: String(items.size + 1), title: req.body.title };
    items.set(item.id, item);
    res.status(201).json(item);
  });
  app.delete('/items/:id', (req, res) => {
    res.sendStatus(items.delete(req.params.id) ? 204 : 404);
  });
  return app;
}
`,
    'vitest.config.ts': `import { defineConfig } from 'vitest/config';

// Requests run several times slower in the browser than in Node.js: give the property more than the default 5s
export default defineConfig({ test: { testTimeout: 30_000 } });
`,
  },
};
