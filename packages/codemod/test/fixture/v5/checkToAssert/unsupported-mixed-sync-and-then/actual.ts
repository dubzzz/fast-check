import * as fc from 'fast-check';
import { myProperty as property } from 'my-property-store';

const out = fc.check(property);
console.log(out.failed);
out.then((outAwaited) => {
  console.log(outAwaited.failed);
});
