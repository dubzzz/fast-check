import * as fc from 'fast-check';
import { describe, it } from 'mocha';

describe('the name of the suite', () => {
  it('the name of the test', function () {
    this.timeout(10_000);
    fc.assert(fc.property(fc.nat(), (n) => true));
  });
});
