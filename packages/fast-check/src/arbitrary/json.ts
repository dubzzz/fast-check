import type { Arbitrary } from '../check/arbitrary/definition/Arbitrary.js';
import { jsonValue } from './jsonValue.js';
import type { JsonSharedConstraints, JsonValue } from './_internals/helpers/JsonConstraintsBuilder.js';
import { assertUnmappable } from './_internals/helpers/SharedUnmapperError.js';

export type { JsonSharedConstraints };

// A JSON text is an object, an array, a string, a number, true, false or null, possibly surrounded by whitespaces
const jsonStartRegex = /^[\t\n\r ]*[[{"\-0-9tfn]/;
const jsonEndRegex = /[\]}"0-9el][\t\n\r ]*$/;

function jsonStringUnmapper(value: unknown): JsonValue {
  assertUnmappable(typeof value === 'string');
  // Not a full validation, JSON.parse does it, but it spares JSON.parse from building a SyntaxError on most invalid texts
  assertUnmappable(jsonStartRegex.test(value) && jsonEndRegex.test(value));
  return JSON.parse(value) as JsonValue;
}

/**
 * For any JSON strings
 *
 * Keys and string values rely on {@link string}
 *
 * @param constraints - Constraints to be applied onto the generated instance (since 2.5.0)
 *
 * @remarks Since 0.0.7
 * @public
 */
export function json(constraints: Readonly<JsonSharedConstraints> = {}): Arbitrary<string> {
  const arb = jsonValue(constraints);
  return arb.map(JSON.stringify, jsonStringUnmapper);
}
