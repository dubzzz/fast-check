// Files of the StackBlitz playground embedded in ../msw.md
// Tests pass as is: follow the comment flagged "Bug" in the sources to bring the bug back
export const mswPlayground = {
  title: 'fast-check + MSW playground',
  openFile: 'todos.spec.ts,todos.ts',
  files: {
    'package.json': `{
  "name": "fast-check-msw-playground",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "vitest"
  },
  "devDependencies": {
    "fast-check": "^5.0.1",
    "msw": "^3.0.12",
    "vitest": "^5.1.2"
  },
  "stackblitz": {
    "installDependencies": true,
    "startCommand": "npx vitest --watch --reporter=verbose"
  }
}
`,
    'todos.spec.ts': `import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { http, HttpResponse } from 'msw/http';
import { setupServer } from 'msw/node';
import { fetchAllTodos } from './todos';

// Differences with the guide, both due to StackBlitz:
// - 'msw/http' (MSW 3) rather than 'msw', which also loads WebSocket support and its BroadcastChannel
// - http rather than https, as MSW 3 cannot mock a second https connection to the same host there

const server = setupServer();
beforeAll(() => server.listen());
afterAll(() => server.close());

// Handlers added with server.use(...) belong to one run: drop them before the next one
const resetHandlers = fc.afterEach(() => server.resetHandlers());

describe('fetchAllTodos', () => {
  it('should return every todo however the server splits them into pages', async () => {
    await fc.assert(
      fc.property(fc.array(fc.array(todoArb, { maxLength: 20 }), { minLength: 1 }), async (pages) => {
        // Arrange
        server.use(
          http.get('http://api.example.com/todos', ({ request }) => {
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
`,
    'todos.ts': `export type Todo = { id: string; title: string };
type Page = { items: Todo[]; nextCursor: string | null };

const limit = 20;

export async function fetchAllTodos(): Promise<Todo[]> {
  const todos: Todo[] = [];
  let cursor: string | null = null;
  do {
    const url = new URL('http://api.example.com/todos');
    url.searchParams.set('limit', String(limit));
    if (cursor !== null) url.searchParams.set('cursor', cursor);
    const page: Page = await fetch(url).then((response) => response.json());
    todos.push(...page.items);
    cursor = page.nextCursor;
    // Bug: comment the line above and uncomment the line below to treat a short page as the last one
    // cursor = page.items.length < limit ? null : page.nextCursor;
  } while (cursor !== null);
  return todos;
}
`,
    'vitest.config.ts': `import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // The property sends hundreds of requests: allow more than 5s in StackBlitz WebContainers
    testTimeout: 60_000,
  },
});
`,
  },
};
