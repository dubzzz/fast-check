import * as fc from 'fast-check';

let mutable = fc.asyncProperty(fc.nat(), (n) => true);
fc.assert(mutable);

var legacy = fc.asyncProperty(fc.nat(), (n) => true);
fc.assert(legacy);
