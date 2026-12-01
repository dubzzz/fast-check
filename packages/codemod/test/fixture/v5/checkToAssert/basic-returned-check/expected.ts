import * as fc from 'fast-check';

function run(property) {
  let out!: fc.RunDetails<unknown>;
  const execution = fc.assert(property, {
    noDefaultPlugins: true,
    plugins: [
      () => ({
        onAllRunsComplete(result) {
          out = result;
        },
      }),
    ],
  });
  if (execution === undefined) {
    return out;
  }
  return execution.then(() => out);
}
