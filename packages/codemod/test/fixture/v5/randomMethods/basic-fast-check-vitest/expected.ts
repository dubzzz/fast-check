import { fc } from '@fast-check/vitest';

function draw(rng: fc.Random) {
  return rng.nextInt(0, 1) === 1;
}
