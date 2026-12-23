import type { TestAPI, TestFunction, TestOptions } from 'vitest';
import type { Arbitrary, GeneratorValue, Parameters } from 'fast-check';
import type { ExtraContext } from './types.js';

import { TestRunner } from 'vitest';
import * as fc from 'fast-check';

type TestCollectorOptions = Omit<TestOptions, 'shuffle'>;

// oxlint-disable-next-line typescript/no-unsafe-function-type
type Sig1 = [name: string | Function, fn: TestFunction<ExtraContext>, options: TestCollectorOptions];
// oxlint-disable-next-line typescript/no-unsafe-function-type
type Sig2 = [name: string | Function, fn?: TestFunction<ExtraContext>, options?: number | TestOptions];
// oxlint-disable-next-line typescript/no-unsafe-function-type
type Sig3 = [name: string | Function, options?: TestCollectorOptions, fn?: TestFunction<ExtraContext>];

/**
 * Enrich the context of Vitest with `g`
 *
 * Vitest defines some properties of its context as non-enumerable getters (eg.: `random`, `expect`).
 * As a spread would drop them, we copy the descriptors of all the properties instead.
 */
function withGenerator<TContext extends object>(context: TContext, g: GeneratorValue): TContext & ExtraContext {
  return Object.defineProperties({} as TContext & ExtraContext, {
    ...Object.getOwnPropertyDescriptors(context),
    g: { value: g, configurable: true, enumerable: true, writable: true },
  });
}

function isSig1OrSig2(args: Sig1 | Sig2 | Sig3): args is Sig1 | Sig2 {
  return typeof args[1] === 'function' || (args[1] === undefined && args[2] === undefined);
}

function taskCollectorBuilder(this: any, ...args: Sig1 | Sig2 | Sig3) {
  const [name, fn, options] = isSig1OrSig2(args) ? args : [args[0], args[2], args[1]];
  const taskName = typeof name === 'function' ? name.name : name;
  TestRunner.getCurrentSuite().task(taskName, {
    ...this,
    ...(typeof options === 'number' ? { timeout: options } : options),
    handler:
      fn !== undefined
        ? async (context) => {
            let calledOnce = false;
            const config = fc.readConfigureGlobal();
            try {
              const parameters: Parameters<unknown> & { includeErrorInReport: boolean; errorWithCause: boolean } = {
                // Remark: We should turn it back to 1 in case g never gets called by the first execution of the predicate
                numRuns: config.numRuns ?? 1,
                endOnFailure: config.endOnFailure ?? true,
                // Added for backward compatibility with fast-check@4
                includeErrorInReport: false,
                // Added for backward compatibility with fast-check@3
                errorWithCause: true,
              };
              await fc.assert(
                fc.asyncProperty(fc.gen(), (g) => {
                  const refinedG: GeneratorValue = Object.assign(
                    <T, TArgs extends unknown[]>(arb: (...params: TArgs) => Arbitrary<T>, ...args: TArgs): T => {
                      calledOnce = true;
                      return g(arb, ...args);
                    },
                    { values: () => g.values() },
                  );
                  return Promise.resolve(fn(withGenerator(context, refinedG)));
                }),
                parameters,
              );
            } catch (error) {
              if (calledOnce) {
                throw error;
              }
              throw (error as { cause?: unknown }).cause;
            }
          }
        : undefined,
  });
}

export const testAPIRefined: TestAPI<ExtraContext> = TestRunner.createTaskCollector(
  taskCollectorBuilder,
) as TestAPI<ExtraContext>;
