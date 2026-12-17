import * as fc from 'fast-check';

const events: string[] = [];
fc.assert(
  fc.property(fc.integer(), Number.isInteger),
  { plugins: [fc.beforeEach(() => {
    events.push('start');
  }), fc.timeout(15)] },
);
// runnerPlugins emits an optional time limit as a conditional spread.
declare const limit: number | undefined;
fc.assert(
  fc.property(fc.integer(), Number.isInteger),
  { plugins: [custom, fc.beforeEach(() => {
    events.push('start');
  }), ...(limit !== void 0 ? [fc.timeout(limit)] : [])] },
);
