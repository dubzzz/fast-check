import * as fc from 'fast-check';
import { myProperty as property } from 'my-property-store';

const out = fc.check(property);
let alias = out;
alias.then((details) => {
  console.log(details.failed);
});
