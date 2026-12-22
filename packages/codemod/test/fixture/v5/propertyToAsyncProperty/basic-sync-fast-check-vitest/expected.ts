import { fc, test } from '@fast-check/vitest';

test('the name of the test', async () => {
  await fc.assert(fc.asyncProperty(fc.nat(), (n) => true));
});
