import * as fc from 'fast-check';
const result = 1;
let result2!: fc.RunDetails<ReturnType<typeof prop.generate>['value']>;
fc.assert(prop, {
  noDefaultPlugins: true,
  plugins: [() => ({ onAllRunsComplete(result3) { result2 = result3; } })],
}).then(() => {
  log({ result: result2 });
});
