import * as fc from 'fast-check';
import { it } from 'mocha';

it('the name of the test', (done) => {
  fc.assert(fc.property(fc.nat(), (n) => true));
  done();
});
