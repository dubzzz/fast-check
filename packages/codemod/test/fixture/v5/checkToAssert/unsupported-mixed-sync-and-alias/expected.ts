import * as fc from 'fast-check';
import { myProperty as property } from 'my-property-store';

const out = fc.check(property);
console.log(out.failed);
const alias = out;
alias.then((details) => {
  console.log(details.failed);
});
