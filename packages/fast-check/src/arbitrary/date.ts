import type { Arbitrary } from '../check/arbitrary/definition/Arbitrary.js';
import { integer } from './integer.js';
import {
  timeToDateMapper,
  timeToDateMapperWithNaN,
  timeToDateUnmapper,
  timeToDateUnmapperWithNaN,
} from './_internals/mappers/TimeToDate.js';
import { DateModeArbitrary } from './_internals/helpers/DateModes.js';

/**
 * Constraints to be applied on {@link date}
 * @since 3.3.0
 */
export interface DateConstraints {
  /**
   * Lower bound of the range (included)
   * @defaultValue new Date(-8640000000000000)
   * @since 1.17.0
   */
  min?: Date;
  /**
   * Upper bound of the range (included)
   * @defaultValue new Date(8640000000000000)
   * @since 1.17.0
   */
  max?: Date;
  /**
   * When set to true, no more "Invalid Date" can be generated.
   * @defaultValue false
   * @since 3.13.0
   */
  noInvalidDate?: boolean;
}

/**
 * Arbitrary of timestamps mapped to dates, NaN standing for the invalid date (when accepted)
 * @param arb - Arbitrary of dates requesting it
 */
function timestampsToDates(arb: DateModeArbitrary): Arbitrary<Date> {
  if (!arb.withInvalidDate) {
    return integer({ min: arb.min, max: arb.max }).map(timeToDateMapper, timeToDateUnmapper);
  }
  const valueForNaN = arb.max + 1;
  return integer({ min: arb.min, max: arb.max + 1 }).map(
    timeToDateMapperWithNaN(valueForNaN),
    timeToDateUnmapperWithNaN(valueForNaN),
  );
}

/**
 * For date between constraints.min or new Date(-8640000000000000) (included) and constraints.max or new Date(8640000000000000) (included)
 *
 * @param constraints - Constraints to apply when building instances
 *
 * @since 1.17.0
 */
export function date(constraints: Readonly<DateConstraints> = {}): Arbitrary<Date> {
  // Date min and max in ECMAScript specification : https://stackoverflow.com/a/11526569/3707828
  const intMin = constraints.min !== undefined ? constraints.min.getTime() : -8640000000000000;
  const intMax = constraints.max !== undefined ? constraints.max.getTime() : 8640000000000000;
  const noInvalidDate = constraints.noInvalidDate;
  if (Number.isNaN(intMin)) throw new Error('fc.date min must be valid instance of Date');
  if (Number.isNaN(intMax)) throw new Error('fc.date max must be valid instance of Date');
  if (intMin > intMax) throw new Error('fc.date max must be greater or equal to min');
  return new DateModeArbitrary(timestampsToDates, intMin, intMax, !noInvalidDate);
}
