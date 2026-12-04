import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import { rolldown } from 'rolldown';

const fastCheckPath = createRequire(import.meta.url).resolve('fast-check');

async function bundle(imported: string[]): Promise<string> {
  const build = await rolldown({
    input: 'entry',
    external: /^pure-rand/,
    logLevel: 'silent',
    plugins: [
      {
        name: 'entry',
        resolveId: (id) => (id === 'entry' ? id : null),
        load: (id) => (id === 'entry' ? `export { ${imported.join(', ')} } from ${JSON.stringify(fastCheckPath)};` : null),
      },
    ],
  });
  // No minification: we only check what tree-shaking removes
  const { output } = await build.generate({ format: 'esm' });
  return output[0].code;
}

describe(`TreeShaking`, () => {
  it.each([
    { content: 'the aliases of Unicode properties', feature: 'stringMatching', marker: 'Changes_When_Casefolded' },
    {
      content: 'the predefined sets of characters',
      feature: 'stringMatching',
      marker: 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_',
    },
  ])('should only bundle $content when $feature is used', async ({ feature, marker }) => {
    expect(await bundle(['assert', 'property', feature])).toContain(marker);
    expect(await bundle(['assert', 'property'])).not.toContain(marker);
  });
});
