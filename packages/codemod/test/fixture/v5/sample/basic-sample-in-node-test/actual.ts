import * as fc from 'fast-check';
import { it } from 'node:test';

it('the name of the test', (t) => {
  const values = fc.sample(fc.nat(), 10);
  t.assert.ok(values.length === 10);
});
