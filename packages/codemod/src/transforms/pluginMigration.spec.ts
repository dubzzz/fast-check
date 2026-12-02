import { describe, expect, it, vi } from 'vitest';
import type { PluginCall, PluginEdit } from './pluginMigration.js';
import { migratePluginCalls, planPluginCalls } from './pluginMigration.js';
import { j, makeApi } from './__test-helpers__/ast.js';

// Helpers
function removeTimeout(site: PluginCall): PluginEdit | undefined {
  if (!site.options.has('timeout')) return undefined;
  return { remove: ['timeout'], plugins: [], shareLocalOptions: true };
}

function timeoutPlugin(site: PluginCall): PluginEdit | undefined {
  const value = site.options.get('timeout');
  if (!value) return undefined;
  return { remove: ['timeout'], plugins: [{ value: j.callExpression(site.member('timeout'), [value]) }] };
}

describe('planPluginCalls', () => {
  it('should defer tree changes and migration callbacks until the plan is applied', () => {
    // Arrange
    const source = "import * as fc from 'fast-check'; fc.assert(prop, { timeout: 1 });";
    const api = makeApi();
    const applied = vi.fn();
    const snapshots: string[] = [];
    const migrate = vi.fn((site: PluginCall): PluginEdit => {
      snapshots.push(j(site.path.scope.path).toSource());
      return { remove: ['timeout'], plugins: [], apply: applied };
    });

    // Act
    const apply = planPluginCalls({ path: 'test.ts', source }, api, migrate);
    const callsBeforeApplying = applied.mock.calls.length;
    const plannedSource = j(migrate.mock.calls[0][0].path.scope.path).toSource();
    const printed = apply();

    // Assert
    expect(callsBeforeApplying).toBe(0);
    expect(plannedSource).toBe(snapshots[0]);
    expect(applied).toHaveBeenCalledOnce();
    expect(printed).toBe("import * as fc from 'fast-check'; fc.assert(prop);");
    expect(api.report).not.toHaveBeenCalled();
  });
});

describe('migratePluginCalls', () => {
  it.each([
    [
      "import * as fc from 'fast-check'; fc.assert(prop, { timeout: 1, seed: 2 });",
      "import * as fc from 'fast-check'; fc.assert(prop, {\n  seed: 2\n});",
    ],
    [
      "import * as fc from 'fast-check'; const opts = { timeout: 1 }; fc.assert(prop, opts);",
      "import * as fc from 'fast-check';fc.assert(prop);",
    ],
    [
      "import * as fc from 'fast-check'; const opts = { timeout: 1 }; fc.assert(first, opts); fc.check(second, opts);",
      "import * as fc from 'fast-check';fc.assert(first);fc.check(second);",
    ],
    [
      "import * as fc from 'fast-check'; fc.configureGlobal({ ...fc.readConfigureGlobal(), timeout: 1 });",
      "import * as fc from 'fast-check';",
    ],
  ])('should remove migrated options in %s', (source, expected) => {
    // Arrange
    const api = makeApi();

    // Act
    const result = migratePluginCalls({ path: 'test.ts', source }, api, removeTimeout);

    // Assert
    expect(result).toBe(expected);
    expect(api.report).not.toHaveBeenCalled();
  });

  it.each([
    ['fc.configureGlobal({ timeout: 1 }); fc.assert(prop, { timeout: 2 });', 'local override and global setup'],
    ['fc.assert(prop, { /* keep */ timeout: 1 });', 'commented options'],
    ['fc.assert(prop, { timeout: load() });', 'evaluation order'],
    ['fc.assert(prop, { timeout: limit, plugins: [custom()] });', 'option evaluation'],
    ['fc.assert(prop, { timeout: 1, plugins: existing });', 'existing plugin list'],
    ['function setup() { fc.configureGlobal({ timeout: 1 }); }', 'installed once'],
    ['fc.configureGlobal({ timeout: 1 }); fc.resetConfigureGlobal();', 'installed once'],
  ])('should preserve and report an unsafe migration for %s', (body, warning) => {
    // Arrange
    const source = `import * as fc from 'fast-check'; ${body}`;
    const api = makeApi();
    const apply = vi.fn();
    const migrate = (site: PluginCall): PluginEdit | undefined => {
      const edit = timeoutPlugin(site);
      return edit && { ...edit, apply };
    };

    // Act
    const result = migratePluginCalls({ path: 'test.ts', source }, api, migrate);

    // Assert
    expect(result).toBe(source);
    expect(api.report).toHaveBeenCalledWith(expect.stringContaining(warning));
    expect(apply).not.toHaveBeenCalled();
  });

  it.each([
    'export const opts = { timeout: 1 }; fc.assert(prop, opts);',
    'const opts = { timeout: 1 }; use(opts); fc.assert(prop, opts);',
    'const opts = { timeout: 1 }, other = 2; fc.assert(prop, opts);',
    'const opts: Options = { timeout: 1 }; fc.assert(first, opts); fc.check(second, opts);',
  ])('should keep constants whose declarations or consumers cannot be rewritten in %s', (body) => {
    // Arrange
    const source = `import * as fc from 'fast-check'; ${body}`;
    const api = makeApi();
    const migrate = vi.fn(removeTimeout);

    // Act
    const result = migratePluginCalls({ path: 'test.ts', source }, api, migrate);

    // Assert
    expect(result).toBe(source);
    expect(migrate).not.toHaveBeenCalled();
  });

  it('should keep shared constants when a migration does not support sharing', () => {
    // Arrange
    const source =
      "import * as fc from 'fast-check'; const opts = { timeout: 1 }; fc.assert(first, opts); fc.check(second, opts);";
    const api = makeApi();

    // Act
    const result = migratePluginCalls({ path: 'test.ts', source }, api, timeoutPlugin);

    // Assert
    expect(result).toBe(source);
  });

  it('should add a collision-free namespace only for an applied named-import migration', () => {
    // Arrange
    const source = "import { assert } from 'fast-check'; const fc = other; assert(prop, { timeout: 1 });";
    const api = makeApi();

    // Act
    const result = migratePluginCalls({ path: 'test.ts', source }, api, timeoutPlugin);
    const root = j(result);
    const namespace = root.find(j.ImportNamespaceSpecifier).nodes()[0].local?.name;
    const plugin = root.find(j.CallExpression, { callee: { type: 'MemberExpression' } }).nodes()[0];

    // Assert
    expect(namespace).toBe('fc2');
    expect(plugin.callee).toMatchObject({ object: { name: namespace }, property: { name: 'timeout' } });
    expect(api.report).not.toHaveBeenCalled();
  });

  it('should preserve readConfigureGlobal and retained settings when installing a global plugin', () => {
    // Arrange
    const source =
      "import * as fc from 'fast-check'; fc.configureGlobal({ ...fc.readConfigureGlobal(), timeout: 1, seed: 2 });";
    const api = makeApi();

    // Act
    const result = migratePluginCalls({ path: 'test.ts', source }, api, timeoutPlugin);
    const root = j(result);
    const settings = root.find(j.ObjectExpression).nodes()[0];
    const installed = root.find(j.CallExpression, { callee: { property: { name: 'installGlobalPlugin' } } }).size();

    // Assert
    expect(settings.properties).toMatchObject([
      { type: 'SpreadElement', argument: { callee: { property: { name: 'readConfigureGlobal' } } } },
      { key: { name: 'seed' }, value: { value: 2 } },
    ]);
    expect(installed).toBe(1);
    expect(api.report).not.toHaveBeenCalled();
  });
});
