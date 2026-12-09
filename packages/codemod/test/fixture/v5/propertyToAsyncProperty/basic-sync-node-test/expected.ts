import * as fc from 'fast-check';
import test from 'node:test';

test('the name of the test', { timeout: 10_000 }, async t => {
  t.diagnostic('running the property');
  await fc.assert(fc.asyncProperty(fc.nat(), (n) => true));
});
