import type { Parameters } from './Parameters.js';

/**
 * Parameters for sampling
 * @since 5.0.0
 */
export type SampleParameters<T, TKind extends 'property' | 'arbitrary'> = TKind extends 'arbitrary'
  ? Parameters<T>
  : Parameters<T> & {
      /**
       * Skip the property's predicate: `false` by default
       * @since 5.0.0
       */
      noPredicateExecution?: boolean;
    };
