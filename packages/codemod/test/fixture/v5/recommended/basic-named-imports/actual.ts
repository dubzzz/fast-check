import { property, asyncProperty as asyncProp, assert, integer } from 'fast-check';

test('sync property', () => {
  assert(property(integer(), () => true));
});

test('async property', async () => {
  await assert(asyncProp(integer(), async () => true));
});
