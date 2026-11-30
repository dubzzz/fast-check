import * as fc from 'fast-check';

function run(property) {
  let stillSync = true;
  let done = false;
  let syncOut!: fc.RunDetails<unknown>;
  let resolve!: (result: typeof syncOut) => void;
  const asyncOut = new Promise<typeof syncOut>((r) => (resolve = r));

  fc.assert(property, {
    noDefaultPlugins: true,
    plugins: [
      () => ({
        onAllRunsComplete(result) {
          done = true;
          if (stillSync) {
            syncOut = result;
          }
          resolve(result);
        },
      }),
    ],
  });
  if (done) {
    return syncOut;
  }
  stillSync = false;
  return asyncOut;
}
