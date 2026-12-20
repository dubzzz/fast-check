// Files of the StackBlitz playground embedded in ../express.md
// Tests pass as is: follow the comment flagged "Bug" in the sources to bring the bug back
export const expressPlayground = {
  title: 'fast-check + Express playground',
  openFile: 'app.spec.ts,app.ts',
  files: {
    'package.json': `{
  "name": "fast-check-express-playground",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "vitest"
  },
  "dependencies": {
    "express": "^5.3.0"
  },
  "devDependencies": {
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
    'app.spec.ts': `import { describe, it, expect } from 'vitest';
import request from 'supertest';
import * as fc from 'fast-check';
import { createApp } from './app';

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
`,
    'app.ts': `import express from 'express';
import { randomUUID } from 'node:crypto';

export type User = { id: string; name: string; tags: string[] };

export function createApp(initialUsers: User[] = []) {
  const users = new Map(initialUsers.map((user) => [user.id, user]));
  const app = express();
  app.use(express.json());

  app.post('/users', (req, res) => {
    const { name, tags = [] } = req.body;
    const validTags = Array.isArray(tags) && tags.every((tag) => typeof tag === 'string');
    if (typeof name !== 'string' || name === '' || !validTags) {
      // Bug: comment the line above and uncomment the line below, a naive check trusting the shape of req.body
      // if (!name) {
      res.status(400).json({ error: 'invalid user' });
      return;
    }
    const user: User = { id: randomUUID(), name, tags: uniqueTags(tags) };
    users.set(user.id, user);
    res.status(201).json(user);
  });

  app.get('/users/:id', (req, res) => {
    const user = users.get(req.params.id);
    if (user === undefined) {
      res.status(404).json({ error: 'not found' });
      return;
    }
    res.json(user);
  });

  return app;
}

function uniqueTags(tags: string[]): string[] {
  return [...new Set(tags)];
}
`,
    'vitest.config.ts': `import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // The property sends a hundred requests or more: allow more than 5s in StackBlitz WebContainers
    testTimeout: 60_000,
  },
});
`,
  },
};
