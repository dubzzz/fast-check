import { j, findCall } from './__test-helpers__/ast.js';
import { describe, expect, it } from 'vitest';
import { inspectOptions, isSimpleOption, readOptions, setOptionsArgument } from './options.js';

describe('inspectOptions', () => {
  it('should keep duplicate entries in source order', () => {
    // Arrange
    const object = j('run({flag: true, flag: false})').find(j.ObjectExpression).nodes()[0];

    // Act
    const { named, hasUnsupportedProperties } = inspectOptions(j, object);

    // Assert
    expect(hasUnsupportedProperties).toBe(false);
    expect([...named]).toEqual([['flag', object.properties]]);
  });

  it.each(['...rest', '[key]: value', "'flag': true", 'get flag() {}'])('should flag unsupported %s', (property) => {
    // Arrange
    const object = j(`run({flag: true, ${property}})`).find(j.ObjectExpression).nodes()[0];

    // Act
    const { named, hasUnsupportedProperties } = inspectOptions(j, object);

    // Assert
    expect(hasUnsupportedProperties).toBe(true);
    expect([...named]).toEqual([['flag', [object.properties[0]]]]);
  });
});

describe('readOptions', () => {
  it.each(['flag: true', "'flag': true"])('should read an option with key %s', (property) => {
    // Arrange
    const object = j(`run({${property}})`).find(j.ObjectExpression).nodes()[0];

    // Act
    const options = readOptions(j, object.properties);

    // Assert
    expect([...options!.keys()]).toEqual(['flag']);
    expect(options!.get('flag')).toMatchObject({ type: 'BooleanLiteral', value: true });
  });

  it.each(['flag: true, flag: false', '...rest', '[key]: value', 'get flag() {}', '1: value'])(
    'should reject ambiguous or unsupported options in %s',
    (properties) => {
      // Arrange
      const object = j(`run({${properties}})`).find(j.ObjectExpression).nodes()[0];

      // Act
      const options = readOptions(j, object.properties);

      // Assert
      expect(options).toBeUndefined();
    },
  );

  it('should preserve method signatures when converting options to functions', () => {
    // Arrange
    const object = j('run({async *hook<T>(value: T): Generator<T> { yield value; }})')
      .find(j.ObjectExpression)
      .nodes()[0];
    const method = j(object).find(j.ObjectMethod).nodes()[0];

    // Act
    const options = readOptions(j, object.properties);

    // Assert
    expect(options!.get('hook')).toMatchObject({
      type: 'FunctionExpression',
      params: method.params,
      body: method.body,
      async: true,
      generator: true,
      returnType: method.returnType,
      typeParameters: method.typeParameters,
    });
  });
});

describe('isSimpleOption', () => {
  it.each([
    { source: 'true', expected: true },
    { source: 'value', expected: true },
    { source: '() => work()', expected: true },
    { source: '[value, [false]]', expected: true },
    { source: 'work()', expected: false },
    { source: 'object.value', expected: false },
    { source: '[work()]', expected: false },
    { source: '[...values]', expected: false },
    { source: '[, value]', expected: false },
  ] as const)('should determine whether $source can be moved without evaluating code', ({ source, expected }) => {
    // Arrange
    const expression = j(`const option = ${source};`).find(j.VariableDeclarator).nodes()[0].init!;

    // Act
    const simple = isSimpleOption(j, expression);

    // Assert
    expect(simple).toBe(expected);
  });
});

describe('setOptionsArgument', () => {
  it.each([
    { source: 'run(input)', replacement: '{}', expectedChanged: false, expectedLength: 1 },
    { source: 'run(input, {})', replacement: '{}', expectedChanged: true, expectedLength: 1 },
    { source: 'run(input)', replacement: '{ seed: 1 }', expectedChanged: true, expectedLength: 2 },
    { source: 'run(input, 10)', replacement: '{ seed: 1 }', expectedChanged: true, expectedLength: 2 },
  ])('should set $source options to $replacement', ({ source, replacement, expectedChanged, expectedLength }) => {
    // Arrange
    const call = findCall(j(source)).node;
    const options = j(`const options = ${replacement};`).find(j.ObjectExpression).nodes()[0];
    const input = call.arguments[0];

    // Act
    const changed = setOptionsArgument(call, 1, options);

    // Assert
    expect(changed).toBe(expectedChanged);
    expect(call.arguments).toHaveLength(expectedLength);
    expect(call.arguments[0]).toBe(input);
  });

  it('should report no change when the same options object is already installed', () => {
    // Arrange
    const call = findCall(j('run(input, { seed: 1 })')).node;
    const options = call.arguments[1];
    if (!j.ObjectExpression.check(options)) throw new Error('Missing options');

    // Act
    const changed = setOptionsArgument(call, 1, options);

    // Assert
    expect(changed).toBe(false);
    expect(call.arguments[1]).toBe(options);
  });
});
