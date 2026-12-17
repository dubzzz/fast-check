import * as fc from 'fast-check';
import { describe, it } from 'mocha';

describe('the name of the suite', () => {
  it('the name of the test', async function() {
    this.timeout(10_000);
    await fc.assert(fc.asyncProperty(fc.nat(), (n) => true));
  });
});
