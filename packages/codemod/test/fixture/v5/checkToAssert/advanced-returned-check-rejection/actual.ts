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
  return fc.check(property);
}

const property = fc.asyncProperty(fc.constant(null), async () => true);
await assert.rejects(Promise.resolve(run(property)), (error) => error === failure);
