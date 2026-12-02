import { j, findCall } from './__test-helpers__/ast.js';
import { describe, expect, it, vi } from 'vitest';
import { applySamplingOptions, prepareSamplingCall, samplingOptions } from './sampling.js';

describe('samplingOptions', () => {
  it.each([
    'opts',
    '{...opts}',
    '{[key]: 1}',
    '{get seed() {}}',
    '{seed: 1, seed: 2}',
    '{noPredicateExecution: false}',
  ])('should leave %s for manual review', (source) => {
    // Arrange
    const call = j(`sample(input, ${source})`).find(j.CallExpression).nodes()[0];

    // Act
    const options = samplingOptions(j, call.arguments[1]);

    // Assert
    expect(options).toBeUndefined();
  });
});

describe('applySamplingOptions', () => {
  it.each([
    ['sample(input, 12)', 1, false, [{ key: { name: 'numRuns' }, value: { value: 12 } }]],
    ['statistics(input, classify)', 2, true, [{ key: { name: 'noPredicateExecution' }, value: { value: true } }]],
  ] as const)('should write the normalized options in %s', (source, index, property, expected) => {
    // Arrange
    const call = j(source).find(j.CallExpression).nodes()[0];
    const inputs = call.arguments.slice(0, index);
    const options = samplingOptions(j, call.arguments[index]);

    // Act
    const changed = applySamplingOptions(j, call, index, options!.object, property);

    // Assert
    expect(changed).toBe(true);
    expect(call.arguments.slice(0, index)).toEqual(inputs);
    expect(call.arguments[index]).toMatchObject({ type: 'ObjectExpression', properties: expected });
  });

  it('should remove empty options while preserving the other arguments', () => {
    // Arrange
    const call = j('statistics(input, classify, {})').find(j.CallExpression).nodes()[0];
    const inputs = call.arguments.slice(0, 2);
    const options = samplingOptions(j, call.arguments[2]);

    // Act
    const changed = applySamplingOptions(j, call, 2, options!.object, false);

    // Assert
    expect(changed).toBe(true);
    expect(call.arguments).toEqual(inputs);
  });

  it.each([false, true, undefined])('should track in-place edits when property is %s', (property) => {
    // Arrange
    const call = j('sample(input, {seed: 1})').find(j.CallExpression).nodes()[0];
    const options = samplingOptions(j, call.arguments[1])!.object;
    const original = [...options.properties];
    const added = property ? [j.objectProperty(j.identifier('noPredicateExecution'), j.booleanLiteral(true))] : [];

    // Act
    const changed = applySamplingOptions(j, call, 1, options, property);

    // Assert
    expect(changed).toBe(property === true);
    expect(call.arguments[1]).toBe(options);
    expect(options.properties).toEqual([...original, ...added]);
  });
});

describe('prepareSamplingCall', () => {
  it.each([
    ['const p = make(); run(p);', true],
    ['run(integer());', false],
    ['let p = make(); run(p);', undefined],
    ['const p = make(); { const p = unknown(); run(p); }', undefined],
    ['const p = make(); { const p = unknown(); } run(p);', true],
  ] as const)('should identify the input in %s and report ambiguity', (source, expected) => {
    // Arrange
    const root = j(`import { property as make, integer } from 'fast-check'; ${source}`);
    const call = findCall(root, 'run');
    const report = vi.fn();
    const message = 'If the sample input is a property, set noPredicateExecution to true.';

    // Act
    const sampling = prepareSamplingCall(j, call, 'test.ts', 'sample', report);

    // Assert
    expect(sampling?.result.argument).toBe(call.node);
    expect(sampling?.property).toBe(expected);
    expect(report.mock.calls).toEqual(expected === undefined ? [[call.node, message]] : []);
  });

  it('should give classifier guidance for an unknown statistics input', () => {
    // Arrange
    const path = j('statistics(input, classify)').find(j.CallExpression).paths()[0];
    const report = vi.fn();

    // Act
    const sampling = prepareSamplingCall(j, path, 'test.ts', 'statistics', report);

    // Assert
    expect(sampling?.result.argument).toBe(path.node);
    expect(sampling?.property).toBeUndefined();
    expect(report.mock.calls).toEqual([
      [
        path.node,
        'If the input is a property, set noPredicateExecution to true and adapt the classifier to receive separate arguments.',
      ],
    ]);
  });

  it('should report only the await failure when the enclosing context is synchronous', () => {
    // Arrange
    const path = j('function f() { sample(unknown); }').find(j.CallExpression).paths()[0];
    const report = vi.fn();

    // Act
    const sampling = prepareSamplingCall(j, path, 'test.ts', 'sample', report);

    // Assert
    expect(sampling).toBeUndefined();
    expect(report.mock.calls).toEqual([[path.node, 'Cannot await sample() in this synchronous context.']]);
  });
});

describe('prepareSamplingCall arbitrary-name heuristic', () => {
  it.each([
    ['arbValue', false],
    ['valueArb', false],
    ['ARB', false],
    ['arbProperty', undefined],
    ['propertyArb', undefined],
    ['value', undefined],
  ] as const)('should infer arbitrary input from %s only when unambiguous', (name, expected) => {
    // Arrange
    const call = findCall(j(`sample(${name});`));
    const report = vi.fn();

    // Act
    const sample = prepareSamplingCall(j, call, 'test.ts', 'sample', report);

    // Assert
    expect(sample?.property).toBe(expected);
    expect(report).toHaveBeenCalledTimes(expected === undefined ? 1 : 0);
  });
});
