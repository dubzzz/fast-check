import type { Arbitrary } from '../check/arbitrary/definition/Arbitrary.js';
import { string } from './string.js';
import type {
  JsonArray,
  JsonObject,
  JsonSharedConstraints,
  JsonValue,
} from './_internals/helpers/JsonConstraintsBuilder.js';
import { jsonConstraintsBuilder } from './_internals/helpers/JsonConstraintsBuilder.js';
import { array } from './array.js';
import { dictionary } from './dictionary.js';
import { letrec } from './letrec.js';
import { oneof } from './oneof.js';
import { createDepthIdentifier } from './_internals/helpers/DepthContext.js';

export type { JsonSharedConstraints, JsonValue };

/**
 * For any JSON compliant values
 *
 * Keys and string values rely on {@link string}
 *
 * As `JSON.parse` preserves `-0`, `jsonValue` can also have `-0` as a value.
 * `jsonValue` must be seen as: any value that could have been built by doing a `JSON.parse` on a given string.
 *
 * @param constraints - Constraints to be applied onto the generated instance
 *
 * @remarks Since 2.20.0
 * @public
 */
export function jsonValue(constraints: Readonly<JsonSharedConstraints> = {}): Arbitrary<JsonValue> {
  const stringArbitrary = string({ unit: constraints.stringUnit });
  const { key, values, depthSize, maxDepth } = jsonConstraintsBuilder(stringArbitrary, constraints);
  // Same values as `anything(jsonConstraintsBuilder(stringArbitrary, constraints))`, but without relying
  // on `anything` so that bundles do not get the code of the features of `anything` not needed by JSON values
  // (sets, maps, typed arrays, sparse arrays, boxed values...)
  const depthIdentifier = createDepthIdentifier();
  const baseArb = oneof(...values) as Arbitrary<JsonValue>;
  return letrec<{ value: JsonValue; key: string; array: JsonArray; object: JsonObject }>((tie) => ({
    value: oneof({ maxDepth, depthSize, depthIdentifier }, baseArb, tie('array'), tie('object')),
    key,
    array: array(tie('value'), { depthIdentifier }),
    object: dictionary(tie('key'), tie('value'), { noNullPrototype: true, depthIdentifier }),
  })).value;
}
