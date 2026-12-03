import * as fc from 'fast-check';
import { test } from 'bun:test';

test.if(process.platform !== 'win32')('the name of the test', async () => {
  await fc.assert(fc.asyncProperty(fc.nat(), (n) => true));
});
