import * as fc from 'fast-check';
import { myProperty as property } from 'my-property-store';

const out = fc.check(property);
const first = out;
const alias = first;
{
  const alias = { failed: false };
  console.log(alias.failed);
}
alias['then']((details) => {
  console.log(details.failed);
});
