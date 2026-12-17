import * as fc from 'fast-check';
import { describe, it } from 'jsr:@std/testing/bdd';

describe('the name of the suite', () => {
  it('the name of the test', () => {
    fc.assert(fc.property(fc.nat(), (n) => true));
  });
});
