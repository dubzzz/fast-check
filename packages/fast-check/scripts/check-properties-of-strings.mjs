// Check that fc.stringMatching produces every sequence listed by Unicode for the properties of strings.
// Usage: node scripts/check-properties-of-strings.mjs [fast-check build, default: lib/fast-check.js]
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readEmojiSequences, unicodeVersion } from './emoji-data.mjs';

const fc = await import(
  process.argv[2] !== undefined ? pathToFileURL(resolve(process.argv[2])).href : '../lib/fast-check.js'
);
const sequences = await readEmojiSequences();

console.log(`Node ${process.version}, Unicode ${unicodeVersion}`);
let failed = false;
const show = (values) =>
  values.slice(0, 10).map((v) => `${v} (${[...v].map((c) => c.codePointAt(0).toString(16)).join(' ')})`);
for (const [property, listed] of sequences) {
  const regex = new RegExp(`^\\p{${property}}$`, 'v');
  let arbitrary;
  try {
    arbitrary = fc.stringMatching(regex);
  } catch (error) {
    console.log(`✗ ${property}: ${error.message}`);
    failed = true;
    continue;
  }
  // Node and the Unicode files should agree, otherwise they are not about the same Unicode version
  const unknownToNode = [...listed].filter((v) => !regex.test(v));
  // canShrinkWithoutContext tells whether the arbitrary can produce exactly this value
  const missing = [...listed].filter((v) => !arbitrary.canShrinkWithoutContext(v));
  // Nothing outside of the Unicode files should be produced, checked on many random values
  const unlisted = [];
  const notDrawn = new Set(listed);
  let effectiveRuns = 0;
  await fc.assert(
    fc.property(fc.noBias(arbitrary), (v) => {
      effectiveRuns += 1;
      if (!listed.has(v)) {
        unlisted.push(v);
      }
      notDrawn.delete(v);
    }),
    {
      numRuns: 20 * listed.size,
      plugins: [
        () => ({
          decorateRun: (nestedRun) => async (v, ctx) => {
            const out = nestedRun(v, ctx);
            if (notDrawn.size === 0) {
              return new fc.PreconditionFailure(true);
            }
            return out;
          },
        }),
      ],
    },
  );
  const ok = unknownToNode.length === 0 && missing.length === 0 && unlisted.length === 0 && notDrawn.size === 0;
  failed ||= !ok;
  console.log(
    `${ok ? '✓' : '✗'} ${property}: ${listed.size} listed by Unicode, ${listed.size - missing.length} producible, ${listed.size - notDrawn.size} drawn in ${effectiveRuns} runs`,
  );
  if (unknownToNode.length !== 0) console.log(`  ${unknownToNode.length} rejected by Node:`, show(unknownToNode));
  if (missing.length !== 0) console.log(`  ${missing.length} cannot be produced:`, show(missing));
  if (notDrawn.size !== 0) console.log(`  ${notDrawn.size} not drawn in ${effectiveRuns} runs:`, show([...notDrawn]));
  if (unlisted.length !== 0) console.log(`  ${unlisted.length} produced but not listed:`, show(unlisted));
}
process.exitCode = failed ? 1 : 0;
