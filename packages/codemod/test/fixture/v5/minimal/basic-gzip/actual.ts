import { expect, test } from 'vitest';
import { promisify } from 'node:util';
import { gzip, gunzip, gzipSync, gunzipSync } from 'node:zlib';
import fc from 'fast-check';

fc.configureGlobal({ timeout: 1000 });

const gzipAsync = promisify(gzip);
const gunzipAsync = promisify(gunzip);

test('round-trips data through gzip synchronously', () => {
  fc.assert(
    fc.property(fc.uint8Array(), (data) => {
      expect(gunzipSync(gzipSync(data))).toEqual(Buffer.from(data));
    }),
  );
});

test('round-trips data through gzip asynchronously', async () => {
  await fc.assert(
    fc.asyncProperty(fc.uint8Array(), async (data) => {
      const compressed = await gzipAsync(data);
      expect(await gunzipAsync(compressed)).toEqual(Buffer.from(data));
    }),
  );
});
