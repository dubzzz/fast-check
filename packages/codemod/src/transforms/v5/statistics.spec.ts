import jscodeshift from 'jscodeshift';
import { describe, expect, it, vi } from 'vitest';
import statistics from './statistics.js';

describe('statistics', () => {
  it('should keep a logger parameter in the options and report it for review', () => {
    // Arrange
    const source =
      "import * as fc from 'fast-check';\nasync function draw(logger) { fc.statistics(fc.nat(), String, { logger }); }";
    const api = { j: jscodeshift, jscodeshift, report: vi.fn(), stats: vi.fn() };

    // Act
    const migrated = statistics({ path: 'example.ts', source }, api);

    // Assert
    expect(migrated).toBe(source.replace('fc.statistics', 'await fc.statistics'));
    expect(api.report).toHaveBeenCalledWith(
      'warning (2:31): Review statistics options and pass the result and original logger to logStatistics.',
    );
  });
});
