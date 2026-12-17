import { describe, it, expect, vi } from 'vitest';
import * as fc from 'fast-check';
import { cloneMethod } from '../../symbols.js';
import { structuralKey } from './StructuralKey.js';

const plainDataArb = fc.anything({
  withBigInt: true,
  withDate: true,
  withMap: true,
  withNullPrototype: true,
  withSet: true,
  withSparseArray: true,
  withTypedArray: true,
});

describe('structuralKey', () => {
  it('should give the same key to structurally equal values', async () =>
    await fc.assert(
      fc.property(plainDataArb, (value) => {
        // Arrange / Act
        const key = structuralKey(value);

        // Assert
        expect(key).not.toBe(undefined);
        expect(structuralKey(deepCopy(value))).toBe(key);
      }),
    ));

  it('should give distinct keys to structurally distinct values', async () =>
    await fc.assert(
      fc.property(plainDataArb, plainDataArb, (a, b) => {
        // Arrange / Act
        const keyA = structuralKey(a);
        const keyB = structuralKey(b);

        // Assert
        expect(keyA === keyB).toBe(fc.stringify(a) === fc.stringify(b));
      }),
    ));

  it('should neither alter values nor depend on the attributes of their properties', async () =>
    await fc.assert(
      fc.property(plainDataArb, (value) => {
        // Arrange
        const frozenCopy = deepFreeze(deepCopy(value));

        // Act / Assert
        expect(structuralKey(frozenCopy)).toBe(structuralKey(value));
      }),
    ));

  it.each`
    description                             | a                            | b
    ${'-0 and 0'}                           | ${-0}                        | ${0}
    ${'integers and doubles'}               | ${1}                         | ${1.5}
    ${'numbers and big integers'}           | ${1}                         | ${1n}
    ${'numbers and strings'}                | ${1}                         | ${'1'}
    ${'booleans and numbers'}               | ${true}                      | ${1}
    ${'NaN and undefined'}                  | ${Number.NaN}                | ${undefined}
    ${'null and undefined'}                 | ${null}                      | ${undefined}
    ${'distinct strings'}                   | ${'a'}                       | ${'b'}
    ${'strings and arrays of characters'}   | ${'ab'}                      | ${['a', 'b']}
    ${'holes and undefined items'}          | ${buildArrayWithHole()}      | ${[undefined, 1]}
    ${'differently nested arrays'}          | ${[[1], 2]}                  | ${[1, [2]]}
    ${'arrays and sets'}                    | ${[1, 2]}                    | ${new Set([1, 2])}
    ${'maps and arrays of entries'}         | ${new Map([[1, 2]])}         | ${[[1, 2]]}
    ${'maps with entries in another order'} | ${new Map([[1, 2], [3, 4]])} | ${new Map([[3, 4], [1, 2]])}
    ${'objects with keys in another order'} | ${{ a: 1, b: 2 }}            | ${{ b: 2, a: 1 }}
    ${'objects with and without prototype'} | ${{}}                        | ${Object.create(null)}
    ${'objects and arrays'}                 | ${{ 0: 1 }}                  | ${[1]}
    ${'typed arrays of distinct types'}     | ${Int8Array.from([1])}       | ${Uint8Array.from([1])}
    ${'typed arrays holding -0 and 0'}      | ${Float64Array.from([-0])}   | ${Float64Array.from([0])}
    ${'typed arrays holding big integers'}  | ${BigInt64Array.from([1n])}  | ${BigInt64Array.from([2n])}
    ${'distinct dates'}                     | ${new Date(0)}               | ${new Date(1)}
    ${'dates and their time'}               | ${new Date(0)}               | ${0}
  `('should give distinct keys to $description', ({ a, b }) => {
    // Arrange / Act
    const keyA = structuralKey(a);
    const keyB = structuralKey(b);

    // Assert
    expect(keyA).not.toBe(undefined);
    expect(keyB).not.toBe(undefined);
    expect(keyA).not.toBe(keyB);
  });

  it.each`
    description                              | a                                  | b
    ${'NaN coming from distinct operations'} | ${[Number.NaN]}                    | ${[0 / 0]}
    ${'sparse arrays built differently'}     | ${buildArrayWithHole()}            | ${Object.assign(Array(2), { 1: 1 })}
    ${'typed arrays holding NaN'}            | ${Float64Array.from([Number.NaN])} | ${Float64Array.from([0 / 0])}
    ${'equal dates'}                         | ${new Date(5)}                     | ${new Date(5)}
    ${'invalid dates'}                       | ${new Date(Number.NaN)}            | ${new Date('invalid')}
    ${'equal big integers'}                  | ${10n ** 30n}                      | ${BigInt('1' + '0'.repeat(30))}
    ${'objects shared or not'}               | ${[sharedObject, sharedObject]}    | ${[{ a: 1 }, { a: 1 }]}
  `('should give the same key to $description', ({ a, b }) => {
    // Arrange / Act
    const keyA = structuralKey(a);

    // Assert
    expect(keyA).not.toBe(undefined);
    expect(structuralKey(b)).toBe(keyA);
  });

  it.each`
    description                                 | value
    ${'functions'}                              | ${() => {}}
    ${'symbols'}                                | ${Symbol('a')}
    ${'instances of classes'}                   | ${new (class A {})()}
    ${'instances of classes extending Array'}   | ${new (class B extends Array {})()}
    ${'boxed primitives'}                       | ${Object(1)}
    ${'errors'}                                 | ${new Error('a')}
    ${'promises'}                               | ${Promise.resolve(1)}
    ${'objects with symbol keys'}               | ${{ [Symbol('a')]: 1 }}
    ${'objects with non-enumerable properties'} | ${Object.defineProperty({}, 'a', { value: 1 })}
    ${'cloneable arrays'}                       | ${Object.defineProperty([1], cloneMethod, { value: () => [1] })}
    ${'cloneable objects'}                      | ${{ [cloneMethod]: () => ({}) }}
    ${'values nesting a function'}              | ${[1, { a: [() => {}] }]}
    ${'values nesting a function in a map'}     | ${new Map([[1, () => {}]])}
    ${'values nesting a function in a set'}     | ${new Set([() => {}])}
    ${'cyclic values'}                          | ${buildCyclicValue()}
    ${'revoked proxies'}                        | ${buildRevokedProxy()}
  `('should not key $description', ({ value }) => {
    // Arrange / Act / Assert
    expect(structuralKey(value)).toBe(undefined);
  });

  it('should not key objects with accessors, without calling them', () => {
    // Arrange
    const get = vi.fn(() => 1);
    const set = vi.fn();

    // Act
    const keyWithGetter = structuralKey([{ a: 1 }, Object.defineProperty({}, 'b', { get, enumerable: true })]);
    const keyWithSetter = structuralKey([{ a: 1 }, Object.defineProperty({}, 'b', { set, enumerable: true })]);

    // Assert
    expect(keyWithGetter).toBe(undefined);
    expect(keyWithSetter).toBe(undefined);
    expect(get).not.toHaveBeenCalled();
    expect(set).not.toHaveBeenCalled();
  });

  it('should not call methods that instances of built-in classes define on themselves', () => {
    // Arrange
    const spy = vi.fn();
    const date = Object.assign(new Date(0), { getTime: spy, valueOf: spy });
    const map = Object.assign(new Map([[1, 2]]), { entries: spy, [Symbol.iterator]: spy });
    const set = Object.assign(new Set([1]), { values: spy, [Symbol.iterator]: spy });
    const typedArray = Object.assign(Int8Array.from([1]), { values: spy, [Symbol.iterator]: spy });

    // Act
    const keys = [date, map, set, typedArray].map((value) => structuralKey(value));

    // Assert
    expect(keys).toEqual([
      structuralKey(new Date(0)),
      structuralKey(new Map([[1, 2]])),
      structuralKey(new Set([1])),
      structuralKey(Int8Array.from([1])),
    ]);
    expect(spy).not.toHaveBeenCalled();
  });

  it('should key values with up to 256 nested levels', () => {
    // Arrange
    const nested = (levels: number): unknown[] => (levels === 1 ? [] : [nested(levels - 1)]);

    // Act / Assert
    expect(structuralKey(nested(256))).not.toBe(undefined);
    expect(structuralKey(nested(257))).toBe(undefined);
  });

  it.each`
    description               | build
    ${'arrays'}               | ${(n: number) => Array(n).fill(0)}
    ${'sparse arrays'}        | ${(n: number) => Array(n)}
    ${'strings'}              | ${(n: number) => 'a'.repeat(n)}
    ${'objects'}              | ${(n: number) => Object.fromEntries(Array.from({ length: n / 2 }, (_, i) => [String.fromCharCode(0x4000 + i), 0]))}
    ${'maps'}                 | ${(n: number) => new Map(Array.from({ length: n }, (_, i) => [i, i]))}
    ${'sets'}                 | ${(n: number) => new Set(Array.from({ length: n }, (_, i) => i))}
    ${'typed arrays'}         | ${(n: number) => new Uint8Array(n)}
    ${'nested arrays'}        | ${(n: number) => Array.from({ length: n / 4 }, () => [0, 0, 0])}
    ${'shared nested arrays'} | ${(n: number) => Array(n / 4).fill([0, 0, 0])}
  `('should only key $description made of up to 1024 items', ({ build }) => {
    // Arrange / Act / Assert
    expect(structuralKey(build(1024))).not.toBe(undefined);
    expect(structuralKey(build(1028))).toBe(undefined);
  });
});

// Helpers

const sharedObject = { a: 1 };

function buildArrayWithHole(): unknown[] {
  const array: unknown[] = [];
  array[1] = 1;
  return array;
}

function buildCyclicValue(): unknown {
  const value: unknown[] = [1];
  value.push(value);
  return value;
}

function buildRevokedProxy(): unknown {
  const { proxy, revoke } = Proxy.revocable({}, {});
  revoke();
  return [proxy];
}

/** Copy value, keeping everything structuralKey reads: holes, -0, prototypes, order of keys and entries */
function deepCopy(value: unknown): unknown {
  if (typeof value !== 'object' || value === null) {
    return value;
  }
  if (Array.isArray(value)) {
    const copy: unknown[] = Array(value.length);
    for (let index = 0; index !== value.length; ++index) {
      if (index in value) {
        copy[index] = deepCopy(value[index]);
      }
    }
    return copy;
  }
  if (value instanceof Date) {
    return new Date(value.getTime());
  }
  if (value instanceof Map) {
    return new Map(Array.from(value, ([k, v]) => [deepCopy(k), deepCopy(v)]));
  }
  if (value instanceof Set) {
    return new Set(Array.from(value, deepCopy));
  }
  if (ArrayBuffer.isView(value)) {
    return (value as Int8Array).slice();
  }
  const copy = Object.create(Object.getPrototypeOf(value));
  for (const key of Reflect.ownKeys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key)!;
    Object.defineProperty(copy, key, { ...descriptor, value: deepCopy(descriptor.value) });
  }
  return copy;
}

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !ArrayBuffer.isView(value)) {
    for (const key of Reflect.ownKeys(value)) {
      deepFreeze((value as Record<PropertyKey, unknown>)[key]);
    }
    if (value instanceof Map) {
      for (const [k, v] of value) {
        deepFreeze(k);
        deepFreeze(v);
      }
    }
    if (value instanceof Set) {
      for (const item of value) {
        deepFreeze(item);
      }
    }
    Object.freeze(value);
  }
  return value;
}
