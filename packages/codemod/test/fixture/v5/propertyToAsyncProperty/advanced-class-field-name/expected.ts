import * as fc from 'fast-check';
const p = fc.asyncProperty(fc.nat(), Boolean);
class Holder {
  p = 1;
}
await fc.assert(p);
