import * as fc from 'fast-check';
import { myProperty as property } from 'my-property-store';

fc.check(property).then((out) => {
  console.log(out.failed);
});
