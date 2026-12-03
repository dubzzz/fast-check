import * as fc from 'fast-check';
import test from 'node:test';

test('the name of the test', { timeout: 10_000 }, (t) => {
  t.diagnostic('running the property');
  fc.assert(fc.property(fc.nat(), (n) => true));
});
