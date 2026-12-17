import type { VerbosityLevel } from './VerbosityLevel.js';
import type { JumpableRandomGenerator } from 'pure-rand/types/JumpableRandomGenerator';
import type { Plugin } from '../../plugin/Plugin.js';

/**
 * Customization of the parameters used to run the properties
 * @since 0.0.7
 */
export interface Parameters<T = void> {
  /**
   * Initial seed of the generator: `Date.now()` by default
   *
   * It can be forced to replay a failed run.
   *
   * In theory, seeds are supposed to be 32-bit integers.
   * In case of double value, the seed will be rescaled into a valid 32-bit integer (eg.: values between 0 and 1 will be evenly spread into the range of possible seeds).
   *
   * @since 0.0.1
   */
  seed?: number;
  /**
   * Random number generator: `xorshift128plus` by default
   *
   * Random generator is the core element behind the generation of random values - changing it might directly impact the quality and performances of the generation of random values.
   * It can be any function able to build a `JumpableRandomGenerator` based on a seed.
   *
   * As required since pure-rand v6.0.0, the random number generator must generate values between -0x80000000 and 0x7fffffff.
   *
   * @since 1.6.0
   */
  randomType?: (seed: number) => JumpableRandomGenerator;
  /**
   * Number of runs before success: 100 by default
   * @since 1.0.0
   */
  numRuns?: number;
  /**
   * Maximal number of skipped values per run
   *
   * Skipped is considered globally, so this value is used to compute maxSkips = maxSkipsPerRun * numRuns.
   * Runner will consider a run to have failed if it skipped maxSkips+1 times before having generated numRuns valid entries.
   *
   * See {@link pre} for more details on pre-conditions
   *
   * @since 1.3.0
   */
  maxSkipsPerRun?: number;
  /**
   * Way to replay a failing property directly with the counterexample.
   * It can be fed with the counterexamplePath returned by the failing test (requires `seed` too).
   * @since 1.0.0
   */
  path?: string;
  /**
   * Enable verbose mode: {@link VerbosityLevel.None} by default
   *
   * Using `verbose: true` is equivalent to `verbose: VerbosityLevel.Verbose`
   *
   * It can prove very useful to troubleshoot issues.
   * See {@link VerbosityLevel} for more details on each level.
   *
   * @since 1.1.0
   */
  verbose?: boolean | VerbosityLevel;
  /**
   * Custom values added at the beginning of generated ones
   *
   * It enables users to come with examples they want to test at every run
   *
   * @since 1.4.0
   */
  examples?: readonly T[];
  /**
   * Stop run on failure
   *
   * It makes the run stop at the first encountered failure without shrinking.
   *
   * When used in complement to `seed` and `path`,
   * it replays only the minimal counterexample.
   *
   * @since 1.11.0
   */
  endOnFailure?: boolean;
  /**
   * Execute the predicate on every value tried while shrinking: `false` by default
   *
   * Once a counterexample has been found, shrinking tries simpler values one after the other and the same value often comes
   * back through distinct shrink paths. By default, a value already executed without failing (passed or rejected by
   * {@link pre}) during the same shrinking is not executed again: neither the predicate nor the hooks of plugins run on it.
   * Values are compared by structure: primitives, arrays, plain objects, `Date`, `Map`, `Set` and typed arrays. Other values,
   * such as instances of classes, functions or cloneable values, are always executed. Skipped values do not appear in the
   * execution summary of {@link VerbosityLevel.VeryVerbose}, and keep their index in the shrink path: replaying a `path`
   * gives the same counterexample with or without this option.
   *
   * Set it to `true` for predicates that may fail on a value they already passed once, such as non-deterministic predicates
   * or predicates depending on the number of times they have been called.
   *
   * @since 5.1.0
   */
  noShrinkCache?: boolean;
  /**
   * Disable the default plugins: `false` by default
   *
   * When set to `true`, {@link assert} skips default failure reporting.
   * Plugins passed through `plugins` or installed globally via
   * {@link installGlobalPlugin} are still executed and may throw, unless
   * globally installed plugins are disabled with `noGlobalPlugins`.
   *
   * @since 4.11.0
   */
  noDefaultPlugins?: boolean;
  /**
   * Disable globally installed plugins: `false` by default
   *
   * When set to `true`, plugins installed via {@link installGlobalPlugin}
   * at either the `'pre'` or `'post'` position are not instantiated for this run. Plugins passed through `plugins` and
   * default plugins are unaffected. Use `noDefaultPlugins` to disable defaults.
   *
   * @since 4.11.0
   */
  noGlobalPlugins?: boolean;
  /**
   * Set of plugins extending the way the property gets executed by the runner
   *
   * Each plugin is instantiated once per run.
   * They can be leveraged to control and enrich the execution flow of each predicate.
   *
   * They come after global plugins installed at the `'pre'` position via {@link installGlobalPlugin},
   * and before global plugins installed at the `'post'` position and the default plugins.
   * At execution time, the first plugin of the resulting array is entered first while the last one is the closest to the predicate.
   * Plugins are instantiated in order.
   *
   * @since 4.10.0
   */
  plugins?: readonly Plugin<T>[];
}
