import { cloneMethod } from '../../symbols.js';

/**
 * Maximal number of items read to compute one key: slots of arrays, characters of strings, properties of objects (and the
 * characters of their names), entries of maps and sets, items of typed arrays. Larger values get no key: hashing them could
 * cost more than the executions it would save.
 */
const MaxItems = 1024;

/** Maximal depth of nested arrays, objects, maps and sets: deeper values, cyclic ones included, get no key */
const MaxDepth = 256;

// Kinds of values, mixed into the hash so that values of distinct kinds never produce the same sequence of words
const KindUndefined = 1;
const KindNull = 2;
const KindFalse = 3;
const KindTrue = 4;
const KindInt32 = 5;
const KindFloat64 = 6;
const KindNaN = 7;
const KindBigInt = 8;
const KindString = 9;
const KindArray = 10;
const KindHole = 11;
const KindObject = 12;
const KindNullPrototypeObject = 13;
const KindDate = 14;
const KindMap = 15;
const KindSet = 16;
const KindEnd = 17;
const KindTypedArray = 18; // + index of the type in typedArrayPrototypes

const typedArrayPrototypes: unknown[] = [
  Int8Array.prototype,
  Uint8Array.prototype,
  Uint8ClampedArray.prototype,
  Int16Array.prototype,
  Uint16Array.prototype,
  Int32Array.prototype,
  Uint32Array.prototype,
  Float32Array.prototype,
  Float64Array.prototype,
  BigInt64Array.prototype,
  BigUint64Array.prototype,
];

const float64 = new Float64Array(1);
const float64Words = new Uint32Array(float64.buffer);

// State of the key being computed: two 32-bit hashes of the same words, a murmur3-like one and an xxhash32-like one
let hashA = 0;
let hashB = 0;
let remainingItems = 0;

// Rq: "| 0" tells the engine that it only deals with 32-bit integers, it is key performance-wise
function stepA(hash: number, word: number): number {
  let k = Math.imul(word | 0, 0xcc9e2d51);
  k = (k << 15) | (k >>> 17);
  const h = (hash | 0) ^ Math.imul(k, 0x1b873593);
  return (Math.imul((h << 13) | (h >>> 19), 5) + 0xe6546b64) | 0;
}

function stepB(hash: number, word: number): number {
  const h = ((hash | 0) + Math.imul(word | 0, 0x85ebca77)) | 0;
  return Math.imul((h << 13) | (h >>> 19), 0x9e3779b1);
}

function mix(word: number): void {
  hashA = stepA(hashA, word);
  hashB = stepB(hashB, word);
}

function mixNumber(value: number): void {
  if (Object.is(value, value | 0)) {
    mix(KindInt32);
    mix(value);
  } else if (value !== value) {
    mix(KindNaN);
  } else {
    // Other numbers, -0 included, are identified by their bits
    float64[0] = value;
    mix(KindFloat64);
    mix(float64Words[0]);
    mix(float64Words[1]);
  }
}

/** Same as calling mix on the length then on each code unit of value, with the state kept in local variables */
function mixString(value: string): void {
  mix(value.length);
  let a = hashA;
  let b = hashB;
  for (let index = 0; index !== value.length; ++index) {
    const word = value.charCodeAt(index);
    a = stepA(a, word);
    b = stepB(b, word);
  }
  hashA = a;
  hashB = b;
}

/**
 * Same as calling mixNumber on the int32 items of array from startIndex up to the first item that is not an int32, with
 * the state kept in local variables: arrays of integers are the most common values
 * @returns The index of the first item that is not an int32, or the length of array
 */
function mixInt32Items(array: unknown[], startIndex: number): number {
  let a = hashA;
  let b = hashB;
  let index = startIndex;
  for (; index !== array.length; ++index) {
    const item = array[index];
    if (typeof item !== 'number' || !Object.is(item, item | 0)) {
      break;
    }
    a = stepA(stepA(a, KindInt32), item);
    b = stepB(stepB(b, KindInt32), item);
  }
  hashA = a;
  hashB = b;
  return index;
}

/** Is there enough budget left to read count more items? */
function consumeItems(count: number): boolean {
  remainingItems -= count;
  return remainingItems >= 0;
}

/**
 * Feed the hash with value
 * @returns false if value cannot be identified by its structure, or not cheaply enough
 */
function visit(value: unknown, depth: number): boolean {
  switch (typeof value) {
    case 'undefined':
      mix(KindUndefined);
      return true;
    case 'boolean':
      mix(value ? KindTrue : KindFalse);
      return true;
    case 'number':
      mixNumber(value);
      return true;
    case 'bigint':
      mix(KindBigInt);
      mixString(String(value));
      return true;
    case 'string':
      if (!consumeItems(value.length)) {
        return false;
      }
      mix(KindString);
      mixString(value);
      return true;
    case 'object':
      break;
    default:
      // Functions and symbols are only equal to themselves
      return false;
  }
  if (value === null) {
    mix(KindNull);
    return true;
  }
  if (depth === MaxDepth) {
    return false;
  }
  if (Array.isArray(value)) {
    // Instances of classes extending Array may hide a state, and cloneable values are stateful
    if (Object.getPrototypeOf(value) !== Array.prototype || cloneMethod in value || !consumeItems(value.length)) {
      return false;
    }
    mix(KindArray);
    mix(value.length);
    for (let index = mixInt32Items(value, 0); index !== value.length; index = mixInt32Items(value, index + 1)) {
      const item: unknown = value[index];
      if (item === undefined && !(index in value)) {
        mix(KindHole);
      } else if (!visit(item, depth + 1)) {
        return false;
      }
    }
    return true;
  }
  const prototype: unknown = Object.getPrototypeOf(value);
  if (prototype === Object.prototype || prototype === null) {
    const keys = Reflect.ownKeys(value);
    if (!consumeItems(keys.length)) {
      return false;
    }
    mix(prototype === null ? KindNullPrototypeObject : KindObject);
    mix(keys.length);
    for (const key of keys) {
      // Symbol keys can hide a state, the clone method included
      if (typeof key !== 'string' || !consumeItems(key.length)) {
        return false;
      }
      // oxlint-disable-next-line typescript/no-non-null-assertion
      const descriptor = Object.getOwnPropertyDescriptor(value, key)!;
      if (!('value' in descriptor) || !descriptor.enumerable) {
        // Accessors would run user code, and non-enumerable properties are skipped by most readers of the value
        return false;
      }
      mixString(key);
      if (!visit(descriptor.value, depth + 1)) {
        return false;
      }
    }
    return true;
  }
  // Built-in methods are called explicitly: instances could shadow them with their own properties
  if (prototype === Date.prototype) {
    mix(KindDate);
    mixNumber(Date.prototype.getTime.call(value));
    return true;
  }
  if (prototype === Map.prototype) {
    mix(KindMap);
    for (const [key, item] of Map.prototype.entries.call(value as Map<unknown, unknown>)) {
      if (!consumeItems(1) || !visit(key, depth + 1) || !visit(item, depth + 1)) {
        return false;
      }
    }
    mix(KindEnd);
    return true;
  }
  if (prototype === Set.prototype) {
    mix(KindSet);
    for (const item of Set.prototype.values.call(value as Set<unknown>)) {
      if (!consumeItems(1) || !visit(item, depth + 1)) {
        return false;
      }
    }
    mix(KindEnd);
    return true;
  }
  const typedArrayIndex = typedArrayPrototypes.indexOf(prototype);
  if (typedArrayIndex !== -1) {
    mix(KindTypedArray + typedArrayIndex);
    // Typed arrays of any type share the same values method
    const items: Iterable<number | bigint> = Int8Array.prototype.values.call(value as Int8Array);
    for (const item of items) {
      if (!consumeItems(1)) {
        return false;
      }
      if (typeof item === 'number') {
        mixNumber(item);
      } else {
        mix(KindBigInt);
        mixString(String(item));
      }
    }
    mix(KindEnd);
    return true;
  }
  // Any other instance (classes, boxed primitives, errors, promises...) may hide a state
  return false;
}

function finalize(hash: number): number {
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b);
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35);
  hash ^= hash >>> 16;
  return hash >>> 0;
}

/**
 * Compute a key identifying a value by its structure, without calling any getter, method or other code of the user,
 * except for the traps of proxies and for accessors defined on the indices of arrays.
 *
 * Values with the same key cannot be told apart by a predicate, unless it relies on the identity of objects (eg.: `===`
 * between two objects, `WeakMap`), on properties of arrays that are not indices, on other own properties of dates, maps,
 * sets or typed arrays, on attributes of properties (eg.: frozen objects), or the 53-bit keys of distinct values collide.
 *
 * Values that are not plain data get no key: functions, symbols, instances of classes other than `Date`, `Map`, `Set` and
 * typed arrays, objects with symbol keys, accessors or non-enumerable properties, cloneable values, values too deep or
 * too large to be hashed cheaply.
 *
 * @returns A 53-bit integer, or `undefined` if value cannot be keyed
 */
export function structuralKey(value: unknown): number | undefined {
  hashA = 0x2545f491;
  hashB = 0x4f6cdd1d;
  remainingItems = MaxItems;
  try {
    if (!visit(value, 0)) {
      return undefined;
    }
  } catch {
    // Traps of proxies can throw, revoked proxies always do
    return undefined;
  }
  return finalize(hashA) * 0x200000 + (finalize(hashB ^ hashA) >>> 11);
}
