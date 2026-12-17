import * as fc from 'fast-check';
import { test as vitestTest, vi } from 'vitest';
import { buildTest } from './internals/TestBuilder.js';
import { testAPIRefined } from './internals/TestAlongGenerator.js';
import { registerFastCheckRandomAdapter } from './internals/RandomAdapter.js';

import type { FastCheckItBuilder } from './internals/TestBuilder.js';
import type { It } from './internals/types.js';

declare module 'vitest' {
  /**
   * Arbitraries of fast-check can be passed to `random.draw` (since vitest\@5.2.0)
   */
  interface RandomDrawable<T> {
    fastCheck: fc.Arbitrary<T>;
  }
}

registerFastCheckRandomAdapter(vi);

export const test: FastCheckItBuilder<It> = buildTest(vitestTest, testAPIRefined, fc);
export const it: FastCheckItBuilder<It> = test;
export { fc };
