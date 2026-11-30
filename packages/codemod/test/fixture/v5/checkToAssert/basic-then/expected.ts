import * as fc from 'fast-check';
import { myProperty as property } from 'my-property-store';

let out!: fc.RunDetails<ReturnType<typeof property.generate>['value']>;
fc.assert(property, {
  noDefaultPlugins: true,
  plugins: [() => ({ onAllRunsComplete(result) { out = result; } })],
}).then(() => {
  console.log(out.failed);
});
