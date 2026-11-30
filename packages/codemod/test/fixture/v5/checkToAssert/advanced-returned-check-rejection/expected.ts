import assert from 'node:assert/strict';
import * as fc from 'fast-check';

const failure = new Error('completion failed');
fc.installGlobalPlugin(
  () => ({
    onAllRunsComplete() {
      throw failure;
    },
  }),
  'post',
);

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

const property = fc.asyncProperty(fc.constant(null), async () => true);
await assert.rejects(Promise.resolve(run(property)), (error) => error === failure);
