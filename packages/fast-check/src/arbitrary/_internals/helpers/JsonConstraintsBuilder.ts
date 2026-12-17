import type { Arbitrary } from '../../../check/arbitrary/definition/Arbitrary.js';
import { boolean } from '../../boolean.js';
import { constant } from '../../constant.js';
import { double } from '../../double.js';
import type { StringConstraints } from '../../string.js';
import type { DepthSize } from './MaxLengthFromMinLength.js';
import type { ObjectConstraints } from './QualifiedObjectConstraints.js';

/**
 * Shared constraints for:
 * - {@link json},
 * - {@link jsonValue},
 *
 * @remarks Since 2.5.0
 * @public
 */
export interface JsonSharedConstraints {
  /**
   * Limit the depth of the object by increasing the probability to generate simple values (defined via values)
   * as we go deeper in the object.
   *
   * @remarks Since 3.0.0 (previously called `depthFactor` in 2.20.0)
   */
  depthSize?: DepthSize;
  /**
   * Maximal depth allowed
   * @defaultValue Number.POSITIVE_INFINITY — _defaulting seen as "max non specified" when `defaultSizeToMaxWhenMaxSpecified=true`_
   * @remarks Since 2.5.0
   */
  maxDepth?: number;
  /**
   * Replace the default unit for strings.
   * @defaultValue undefined
   * @remarks Since 3.23.0
   */
  stringUnit?: StringConstraints['unit'];
}

/**
 * `ObjectConstraints` derived from a `JsonSharedConstraints`
 */
export type JsonObjectConstraints = Required<Pick<ObjectConstraints, 'key' | 'values'>> &
  Pick<ObjectConstraints, 'depthSize' | 'maxDepth'>;

/**
 * Derive `ObjectConstraints` from a `JsonSharedConstraints`
 */
export function jsonConstraintsBuilder(
  stringArbitrary: Arbitrary<string>,
  constraints: Readonly<JsonSharedConstraints>,
): JsonObjectConstraints {
  const { depthSize, maxDepth } = constraints;
  const key = stringArbitrary;
  const values = [
    boolean(), // any boolean
    double({ noDefaultInfinity: true, noNaN: true }), // any number
    stringArbitrary, // any string
    constant(null),
  ];
  return { key, values, depthSize, maxDepth };
}

/**
 * Typings for a Json array
 * @remarks Since 2.20.0
 * @public
 */
export type JsonArray = Array<JsonValue>;

/**
 * Typings for a Json object
 * @remarks Since 2.20.0
 * @public
 */
export type JsonObject = { [key in string]?: JsonValue };

/**
 * Typings for a Json value
 * @remarks Since 2.20.0
 * @public
 */
export type JsonValue = boolean | number | string | null | JsonArray | JsonObject;
