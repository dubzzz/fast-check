import * as fc from 'fast-check';
import { myProperty as property } from 'my-property-store';

const out = await fc.check(property);
console.log(out.failed);
