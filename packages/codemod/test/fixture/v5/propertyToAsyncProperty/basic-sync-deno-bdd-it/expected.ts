import * as fc from 'fast-check';
import { describe, it } from 'jsr:@std/testing/bdd';

describe('the name of the suite', () => {
  it('the name of the test', async () => {
    await fc.assert(fc.asyncProperty(fc.nat(), (n) => true));
  });
});
