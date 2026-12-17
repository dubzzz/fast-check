import * as fc from 'fast-check';
import { myProperty as property } from 'my-property-store';

let runDetails!: fc.RunDetails<ReturnType<typeof property.generate>['value']>;

const out = fc.assert(property, {
  noDefaultPlugins: true,
  plugins: [() => ({ onAllRunsComplete(result) { runDetails = result; } })],
}).then(() => runDetails);

const alias = out;
alias['then']((details) => {
  console.log(details.failed);
});
