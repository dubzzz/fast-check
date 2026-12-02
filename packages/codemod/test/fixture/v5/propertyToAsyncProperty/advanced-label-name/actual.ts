import * as fc from 'fast-check';
const p = fc.property(fc.nat(), Boolean);
p: for (const value of []) {
  break p;
}
await fc.assert(p);
