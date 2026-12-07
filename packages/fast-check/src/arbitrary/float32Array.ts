import type { Arbitrary } from '../check/arbitrary/definition/Arbitrary.js';
import type { FloatConstraints } from './float.js';
import { float } from './float.js';
import { array } from './array.js';
import type { SizeForArbitrary } from './_internals/helpers/MaxLengthFromMinLength.js';
import { sharedUnmapperError } from './_internals/helpers/SharedUnmapperError.js';

/**
 * Constraints to be applied on {@link float32Array}
 * @remarks Since 2.9.0
 * @public
 */
export type Float32ArrayConstraints = {
  /**
   * Lower bound of the generated array size
   * @defaultValue 0
   * @remarks Since 2.9.0
   */
  minLength?: number;
  /**
   * Upper bound of the generated array size
   * @defaultValue 0x7fffffff — _defaulting seen as "max non specified" when `defaultSizeToMaxWhenMaxSpecified=true`_
   * @remarks Since 2.9.0
   */
  maxLength?: number;
  /**
   * Define how large the generated values should be (at max)
   * @remarks Since 2.22.0
   */
  size?: SizeForArbitrary;
} & FloatConstraints;

function toTypedMapper(data: number[]): Float32Array<ArrayBuffer> {
  return Float32Array.from(data);
}

function fromTypedUnmapper(value: unknown): number[] {
  if (!(value instanceof Float32Array)) throw sharedUnmapperError;
  return [...value];
}

/**
 * For Float32Array
 * @remarks Since 2.9.0
 * @public
 */
export function float32Array(
  constraints: Readonly<Float32ArrayConstraints> = {},
): Arbitrary<Float32Array<ArrayBuffer>> {
  return array(float(constraints), constraints).map(toTypedMapper, fromTypedUnmapper);
}
