import * as fc from 'fast-check';
import { myProperty as property } from 'my-property-store';

let out!: fc.RunDetails<ReturnType<typeof property.generate>['value']>;
await fc.assert(property, {
  noDefaultPlugins: true,
  plugins: [() => ({ onAllRunsComplete(result) { out = result; } })],
});
console.log(out.failed);
