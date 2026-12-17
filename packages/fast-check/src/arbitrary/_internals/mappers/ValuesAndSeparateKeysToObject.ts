import type { EnumerableKeyOf } from '../helpers/EnumerableKeysExtractor.js';
import { assertUnmappable } from '../helpers/SharedUnmapperError.js';

type OrderedValues<T, TNoKey> = (T[keyof T] | TNoKey)[];
type ObjectDefinition<T, TNoKey> = [/*items*/ ...OrderedValues<T, TNoKey>, /*null prototype*/ boolean];

export function buildValuesAndSeparateKeysToObjectMapper<T, TNoKey>(keys: EnumerableKeyOf<T>[], noKeyValue: TNoKey) {
  return function valuesAndSeparateKeysToObjectMapper(
    definition: ObjectDefinition<T, TNoKey>,
  ): Partial<T> & Pick<T, EnumerableKeyOf<T>> {
    const withNullPrototype = definition[definition.length - 1];
    const obj: Partial<Record<EnumerableKeyOf<T>, T[keyof T]>> = withNullPrototype ? Object.create(null) : {};
    for (let idx = 0; idx !== keys.length; ++idx) {
      const valueWrapper = definition[idx];
      if (valueWrapper !== noKeyValue) {
        const key = keys[idx];
        if (key === '__proto__') {
          Object.defineProperty(obj, key, {
            value: valueWrapper,
            configurable: true,
            enumerable: true,
            writable: true,
          });
        } else {
          obj[key] = valueWrapper as T[keyof T];
        }
      }
    }
    return obj as Partial<T> & Pick<T, EnumerableKeyOf<T>>;
  };
}

export function buildValuesAndSeparateKeysToObjectUnmapper<T, TNoKey>(keys: EnumerableKeyOf<T>[], noKeyValue: TNoKey) {
  return function valuesAndSeparateKeysToObjectUnmapper(value: unknown): ObjectDefinition<T, TNoKey> {
    assertUnmappable(typeof value === 'object' && value !== null);
    const hasNullPrototype = Object.getPrototypeOf(value) === null;
    const hasObjectPrototype = 'constructor' in value && value.constructor === Object;
    assertUnmappable(hasNullPrototype || hasObjectPrototype);
    let extractedPropertiesCount = 0;
    const extractedValues: OrderedValues<T, TNoKey> = [];
    for (let idx = 0; idx !== keys.length; ++idx) {
      const descriptor = Object.getOwnPropertyDescriptor(value, keys[idx]);
      if (descriptor !== undefined) {
        assertUnmappable(descriptor.configurable && descriptor.enumerable && descriptor.writable);
        assertUnmappable(descriptor.get === undefined && descriptor.set === undefined);
        ++extractedPropertiesCount;
        extractedValues.push(descriptor.value);
      } else {
        extractedValues.push(noKeyValue);
      }
    }
    const namePropertiesCount = Object.getOwnPropertyNames(value).length;
    const symbolPropertiesCount = Object.getOwnPropertySymbols(value).length;
    assertUnmappable(extractedPropertiesCount === namePropertiesCount + symbolPropertiesCount);
    return [...extractedValues, hasNullPrototype];
  };
}
