import type { Parameters } from './Parameters.js';

/**
 * Parameters for {@link statistics}
 * @since 5.0.0
 * @public
 */
export type StatisticsParameters<T, TKind extends 'property' | 'arbitrary'> = TKind extends 'arbitrary'
  ? Parameters<T>
  : Parameters<T> & {
      /**
       * Skip the property's predicate: `false` by default
       * @since 5.0.0
       */
      noPredicateExecution?: boolean;
    };
