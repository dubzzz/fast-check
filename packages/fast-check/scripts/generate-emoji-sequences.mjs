// Generate src/arbitrary/_internals/data/EmojiSequences.ts from the emoji sequences listed by Unicode.
// Run it with `pnpm run emoji-sequences`, which then checks the build with check-properties-of-strings.mjs.
import { writeFileSync } from 'node:fs';
import { readEmojiSequences, unicodeVersion } from './emoji-data.mjs';

const anyTone = '\u{1F3FB}';
const tones = /[\u{1F3FB}-\u{1F3FF}]/gu;
const withOrWithoutTones = (shape) => {
  const [first, ...rest] = shape.split(anyTone);
  let variants = [first];
  for (const part of rest) {
    const next = [];
    for (const v of variants) {
      for (const t of ['', '🏻', '🏼', '🏽', '🏾', '🏿']) {
        next.push(v + t + part);
      }
    }
    variants = next;
  }
  return variants;
};

const sequences = await readEmojiSequences();

// Every skin tone becomes 🏻, standing for any or no skin tone: drop the shapes it already covers
const shapes = [
  ...new Set(
    [...sequences.get('RGI_Emoji_Tag_Sequence'), ...sequences.get('RGI_Emoji_ZWJ_Sequence')].map((s) =>
      s.replace(tones, anyTone),
    ),
  ),
];
const covered = new Set(
  shapes.filter((s) => s.includes(anyTone)).flatMap((s) => withOrWithoutTones(s).map((v) => v.replace(tones, anyTone))),
);

// Split shapes after their last U+200D into prefix and suffix, then merge the prefixes sharing the same suffixes
const suffixesByPrefix = new Map();
for (const shape of shapes.filter((s) => s.includes(anyTone) || !covered.has(s))) {
  const index = shape.lastIndexOf('\u200D') + 1;
  const prefix = shape.slice(0, index).replaceAll('\u200D', '-');
  if (!suffixesByPrefix.has(prefix)) suffixesByPrefix.set(prefix, []);
  suffixesByPrefix.get(prefix).push(shape.slice(index));
}
const prefixesBySuffixes = new Map();
for (const [prefix, suffixes] of suffixesByPrefix) {
  const key = suffixes.join(',');
  if (!prefixesBySuffixes.has(key)) prefixesBySuffixes.set(key, []);
  prefixesBySuffixes.get(key).push(prefix);
}
const rows = [...prefixesBySuffixes].map(([suffixes, prefixes]) => `${prefixes.join(',')}:${suffixes}`);

// Rows are written into string literals: refuse anything but emojis and the separators above
const unexpected = rows.find((row) => !/^[\p{Emoji}\p{Emoji_Component},:-]*$/u.test(row));
if (unexpected !== undefined) {
  throw new Error(`Unexpected characters in the emoji sequences: ${JSON.stringify(unexpected)}`);
}

const file = new URL('../src/arbitrary/_internals/data/EmojiSequences.ts', import.meta.url);
writeFileSync(
  file,
  `// Do not edit, generated code: run \`pnpm run emoji-sequences\` in packages/fast-check
// RGI_Emoji_Tag_Sequence and RGI_Emoji_ZWJ_Sequence of Unicode ${unicodeVersion}, as "prefixes:suffixes" rows producing
// each prefix followed by each suffix, where "-" stands for U+200D and 🏻 for any or no skin tone
export const emojiSequences: string[] = [
${rows.map((row) => `  '${row}',\n`).join('')}];
`,
);
console.log(`Wrote ${rows.length} rows to ${file.pathname}`);
