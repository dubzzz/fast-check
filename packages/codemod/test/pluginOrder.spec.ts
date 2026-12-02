import { describe, expect, it } from 'vitest';
import lifecyclePlugins from '../src/transforms/v5/lifecyclePlugins.js';
import runnerPlugins from '../src/transforms/v5/runnerPlugins.js';

import { j, makeApi } from '../src/transforms/__test-helpers__/ast.js';

describe('runnerPlugins followed by lifecyclePlugins', () => {
  it.each(['50', 'limit'])(
    'should insert lifecycle hooks before the runner plugin generated for timeout %s',
    (timeout) => {
      // Arrange
      const api = makeApi();
      const file = {
        path: 'test.ts',
        source: `import * as fc from 'fast-check';
      fc.assert(fc.property(fc.nat(), Number.isInteger).beforeEach(() => {}), {plugins: [custom], timeout: ${timeout}});`,
      };
      const timeoutCall = { type: 'CallExpression', callee: { property: { name: 'timeout' } } };

      // Act
      const source = runnerPlugins(file, api);
      const migrated = lifecyclePlugins({ ...file, source }, api);

      const plugins = j(migrated).find(j.ArrayExpression).nodes()[0];

      // Assert
      expect(plugins.elements).toMatchObject([
        { type: 'Identifier', name: 'custom' },
        { type: 'CallExpression', callee: { property: { name: 'beforeEach' } } },
        timeout === 'limit'
          ? { type: 'SpreadElement', argument: { consequent: { elements: [timeoutCall] } } }
          : timeoutCall,
      ]);
      expect(api.report).not.toHaveBeenCalled();
    },
  );
});
