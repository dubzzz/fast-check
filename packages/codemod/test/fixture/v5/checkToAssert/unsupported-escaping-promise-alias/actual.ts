import * as fc from 'fast-check';
import { myProperty as property } from 'my-property-store';

const out = fc.check(property);
const alias = out;
consume(alias);
alias.then((details) => {
  console.log(details.failed);
});
