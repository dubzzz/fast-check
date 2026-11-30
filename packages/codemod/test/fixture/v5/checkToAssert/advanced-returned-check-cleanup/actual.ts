import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import * as fc from 'fast-check';

const cleanupStarted = Promise.withResolvers<void>();
const releaseCleanup = Promise.withResolvers<void>();
let cleaned = false;
fc.installGlobalPlugin(
  () => ({
    async afterAll() {
      cleanupStarted.resolve();
      await releaseCleanup.promise;
      cleaned = true;
    },
  }),
  'post',
);

function run(property) {
  return fc.check(property);
}

const property = fc.asyncProperty(fc.constant(null), async () => true);
let settled = false;
const pending = Promise.resolve(run(property)).then((details) => {
  settled = true;
  return details;
});
await cleanupStarted.promise;
await setImmediate();
assert.equal(settled, false);
releaseCleanup.resolve();
const details = await pending;
assert.equal(cleaned, true);
assert.equal(details.failed, false);
