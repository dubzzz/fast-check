import * as fc from 'fast-check';
import { test } from 'vitest';

test('the name of the test', async ({ expect }) => {
  await fc.assert(fc.asyncProperty(fc.nat(), (n) => expect(n).toBeGreaterThanOrEqual(0)));
});
