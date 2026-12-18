import { stringify } from '../../../utils/stringify.js';

/** Key used in place of -0 when grouping primitive values */
const MinusZeroKey = Symbol('-0');

function isPrimitive(value: unknown): boolean {
  return (typeof value !== 'object' && typeof value !== 'function') || value === null;
}

/**
 * Serialize a non-primitive value, `undefined` if it cannot be serialized
 * (eg.: getters or custom toString methods throwing)
 */
function safeStringify(value: unknown): string | undefined {
  try {
    return stringify(value);
  } catch {
    return undefined;
  }
}

/**
 * Check if two values can be considered as equal:
 * - either the same value in the sense of `Object.is`,
 * - or two non-primitive values sharing the same serialized representation
 *
 * The check is an heuristic for non-primitive values: it must only be used to choose what to try
 */
export function areEqualValues(valueA: unknown, valueB: unknown): boolean {
  if (Object.is(valueA, valueB)) {
    return true;
  }
  if (isPrimitive(valueA) || isPrimitive(valueB)) {
    return false;
  }
  const serializedA = safeStringify(valueA);
  return serializedA !== undefined && serializedA === safeStringify(valueB);
}

/**
 * Find the values being equal to others and group their indices together.
 * Non-primitive values that cannot be serialized are never grouped.
 *
 * @param values - Values to be grouped
 * @returns Groups made of at least two indices (in increasing order) referencing equal values
 */
export function groupEqualValues(values: readonly unknown[]): number[][] {
  const groups: number[][] = [];
  const groupForPrimitive = new Map<unknown, number[]>();
  const groupForSerialized = new Map<string, number[]>();
  for (let index = 0; index !== values.length; ++index) {
    const value = values[index];
    let group: number[] | undefined;
    if (isPrimitive(value)) {
      // Map keys rely on SameValueZero, -0 has to be put apart from 0 to stick to Object.is
      const key = Object.is(value, -0) ? MinusZeroKey : value;
      group = groupForPrimitive.get(key);
      if (group === undefined) {
        groupForPrimitive.set(key, [index]);
      }
    } else {
      const serialized = safeStringify(value);
      if (serialized === undefined) {
        continue;
      }
      group = groupForSerialized.get(serialized);
      if (group === undefined) {
        groupForSerialized.set(serialized, [index]);
      }
    }
    if (group !== undefined) {
      if (group.length === 1) {
        groups.push(group); // the group has just been confirmed
      }
      group.push(index);
    }
  }
  return groups;
}

/**
 * Zip iterators of values as long as all of them still have values and the values for a given step are equal
 *
 * @param its - Iterators to be zipped together, each of them being consumed (nothing is produced when empty)
 */
export function* zipWhileEqualValues<T extends { value_: unknown }>(its: IteratorObject<T>[]): IteratorObject<T[]> {
  if (its.length === 0) {
    return undefined;
  }
  while (true) {
    const zipped: T[] = [];
    for (let index = 0; index !== its.length; ++index) {
      const cur = its[index].next();
      if (cur.done || (index !== 0 && !areEqualValues(zipped[0].value_, cur.value.value_))) {
        return undefined;
      }
      zipped.push(cur.value);
    }
    yield zipped;
  }
}
