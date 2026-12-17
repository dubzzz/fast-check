import * as fc from 'fast-check';
import { myProperty as property } from 'my-property-store';

const out = fc.check(property);
console.log(out.failed);
const outAwaited = await out;
console.log(outAwaited.failed);
