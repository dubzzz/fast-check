import * as fc from 'fast-check';
import { it } from 'node:test';

it('the name of the test', async t => {
  const values = await fc.sample(fc.nat(), {
    numRuns: 10
  });
  t.assert.ok(values.length === 10);
});
