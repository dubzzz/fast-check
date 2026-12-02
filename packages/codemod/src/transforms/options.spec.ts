import jscodeshift from 'jscodeshift';
import { describe, expect, it } from 'vitest';
import { inspectOptions, isSimpleOption, readOptions } from './options.js';

const j = jscodeshift.withParser('ts');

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
    ['true', true],
    ['value', true],
    ['() => work()', true],
    ['[value, [false]]', true],
    ['work()', false],
    ['object.value', false],
    ['[work()]', false],
    ['[...values]', false],
    ['[, value]', false],
  ] as const)('should determine whether %s can be moved without evaluating code', (source, expected) => {
    // Arrange
    const expression = j(`const option = ${source};`).find(j.VariableDeclarator).nodes()[0].init!;

    // Act
    const simple = isSimpleOption(j, expression);

    // Assert
    expect(simple).toBe(expected);
  });
});
