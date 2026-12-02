import { describe, expect, it, vi } from 'vitest';
import type { PluginCall } from './pluginMigration.js';
import { reporting } from './runnerReporting.js';
import { readOptions } from './options.js';
import { j, findCall } from './__test-helpers__/ast.js';

describe('reporting', () => {
  it('should leave options alone when no custom reporter is configured', () => {
    // Arrange
    const site = reportingSite('run({ seed: 1 });');

    // Act
    const edit = reporting(site);

    // Assert
    expect(edit).toEqual({ remove: [], plugins: [] });
    expect(site.report).not.toHaveBeenCalled();
  });

  it('should discard an unused inline reporter on check', () => {
    // Arrange
    const site = reportingSite('run({ reporter: () => {}, includeErrorInReport: true });', { runner: 'check' });

    // Act
    const edit = reporting(site);

    // Assert
    expect(edit).toEqual({ remove: ['reporter', 'includeErrorInReport'], plugins: [] });
  });

  it('should plan a completion hook without mutating the callback', () => {
    // Arrange
    const site = reportingSite('run({ reporter: (details) => use(details), markInterruptAsFailure: true });');
    const callback = site.options.get('reporter')!;
    const original = j(callback).toSource();

    // Act
    const edit = reporting(site);
    const guard = j(edit!.plugins[0].value).find(j.IfStatement).nodes()[0];
    const callbackAfterPlanning = j(callback).toSource();

    // Assert
    expect(callbackAfterPlanning).toBe(original);
    expect(edit?.parameters).toMatchObject({ noDefaultPlugins: { value: true } });
    expect(guard.test).toMatchObject({ type: 'LogicalExpression', operator: '&&' });
    expect(site.report).not.toHaveBeenCalled();
  });

  it.each([
    { source: 'run({ reporter: () => {}, asyncReporter: async () => {} });', warning: 'reporting policy' },
    { source: 'run({ reporter: () => {}, noDefaultPlugins: true });', warning: 'reporting policy' },
    { source: 'run({ reporter: object.callback });', warning: 'expression' },
    { source: 'function f(reporter) { run({ reporter }); }', warning: 'reporter reference' },
    { source: 'run({ reporter: function () { use(this); } });', warning: 'receiver' },
  ])('should report unsafe reporter options in $source', ({ source, warning }) => {
    // Arrange
    const site = reportingSite(source);

    // Act
    const edit = reporting(site);

    // Assert
    expect(edit).toBeUndefined();
    expect(site.report).toHaveBeenCalledWith(expect.stringContaining(warning));
  });

  it.each([undefined, 'fc'] as const)('should type a global completion hook with namespace %s', (typeNamespace) => {
    // Arrange
    const site = reportingSite('run({ reporter: () => {} });', { runner: 'configureGlobal', typeNamespace });

    // Act
    const edit = reporting(site);
    const factory = edit!.plugins[0].value;
    const annotation = j.ArrowFunctionExpression.check(factory) ? factory.returnType : undefined;

    // Assert
    expect(annotation).toMatchObject({
      type: 'TSTypeAnnotation',
      typeAnnotation: { type: typeNamespace ? 'TSTypeReference' : 'TSImportType' },
    });
  });
});

// Helpers
function reportingSite(source: string, overrides: Partial<PluginCall> = {}): PluginCall {
  const path = findCall(j(source), 'run');
  const options = path.node.arguments[0];
  if (!j.ObjectExpression.check(options)) throw new Error('Missing options');
  return {
    j,
    runner: 'assert',
    hasCheck: false,
    typescript: true,
    call: path.node,
    path,
    options: readOptions(j, options.properties)!,
    member: (name) => j.memberExpression(j.identifier('fc'), j.identifier(name)),
    namedFastCheckExport: () => undefined,
    report: vi.fn(),
    ...overrides,
  };
}
