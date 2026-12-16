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
    {
      source: 'sample(input, 12)',
      index: 1,
      property: false,
      expected: [{ key: { name: 'numRuns' }, value: { value: 12 } }],
    },
    {
      source: 'statistics(input, classify)',
      index: 2,
      property: true,
      expected: [{ key: { name: 'noPredicateExecution' }, value: { value: true } }],
    },
  ] as const)('should write the normalized options in $source', ({ source, index, property, expected }) => {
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
    { source: 'const p = make(); run(p);', expected: true },
    { source: 'run(integer());', expected: false },
    { source: 'let p = make(); run(p);', expected: undefined },
    { source: 'const p = make(); { const p = unknown(); run(p); }', expected: undefined },
    { source: 'const p = make(); { const p = unknown(); } run(p);', expected: true },
  ] as const)('should identify the input in $source and report ambiguity', ({ source, expected }) => {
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

  it.each([
    'sample(arb);',
    'sample(arbValue);',
    'sample(valueArb);',
    'import { userArb } from "./arbitraries"; sample(userArb);',
    'async function helper(arb) { sample(arb); }',
    'const arb = makeArbitrary(); sample(arb);',
  ])('should report the input of %s since its name does not establish its kind', (source) => {
    // Arrange
    const call = findCall(j(source), 'sample');
    const report = vi.fn();

    // Act
    const sample = prepareSamplingCall(j, call, 'test.ts', 'sample', report);

    // Assert
    expect(sample?.result.argument).toBe(call.node);
    expect(sample?.property).toBeUndefined();
    expect(report.mock.calls).toEqual([
      [call.node, 'If the sample input is a property, set noPredicateExecution to true.'],
    ]);
  });
});
