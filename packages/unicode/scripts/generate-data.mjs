// Generate src/internals/data/UnicodeData.ts out of the Unicode Character Database.
//
// Usage: node scripts/generate-data.mjs [cache-directory]
// The optional cache directory keeps the downloaded files and avoids fetching them twice.
//
// The file gathers the data needed to apply the grapheme cluster boundaries rules of UAX #29
// for all the versions of Unicode listed in `versions`. Whenever a property depends on the version,
// it gets stored as a mask: bit N is set when the property holds for the N-th version.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Versions of Unicode shipped by the releases of Node 22: 22.0 has 15.1, 22.12 has 16.0 and latest ones have 17.0 */
const versions = ['15.1.0', '16.0.0', '17.0.0'];
const everyVersion = (1 << versions.length) - 1;
const numCodePoints = 0x110000;

const outputPath = join(import.meta.dirname, '..', 'src', 'internals', 'data', 'UnicodeData.ts');
const cacheDirectory = process.argv[2];

async function readUnicodeFile(version, path) {
  const cachePath =
    cacheDirectory !== undefined ? join(cacheDirectory, `${version}-${path.replace(/\//g, '-')}`) : undefined;
  if (cachePath !== undefined && existsSync(cachePath)) {
    return readFileSync(cachePath, 'utf8');
  }
  const response = await fetch(`https://www.unicode.org/Public/${version}/ucd/${path}`);
  if (!response.ok) {
    throw new Error(`Unable to download ${path} for Unicode ${version}, got status ${response.status}`);
  }
  const content = await response.text();
  if (cachePath !== undefined) {
    mkdirSync(cacheDirectory, { recursive: true });
    writeFileSync(cachePath, content);
  }
  return content;
}

/** Call onEntry for each "first..last ; field ; field" line of a file of the Unicode Character Database */
function forEachEntry(content, onEntry) {
  for (const rawLine of content.split('\n')) {
    const line = rawLine.split('#')[0].trim();
    if (line === '') {
      continue;
    }
    const [range, ...fields] = line.split(';').map((field) => field.trim());
    const [first, last = first] = range.split('..');
    onEntry(parseInt(first, 16), parseInt(last, 16), fields);
  }
}

async function loadVersion(version) {
  const graphemeClusterBreak = Array.from({ length: numCodePoints }, () => 'Other');
  const generalCategory = Array.from({ length: numCodePoints }, () => 'Cn');
  const indicConjunctBreak = Array.from({ length: numCodePoints }, () => 'None');
  const extendedPictographic = Array.from({ length: numCodePoints }, () => false);
  forEachEntry(await readUnicodeFile(version, 'auxiliary/GraphemeBreakProperty.txt'), (first, last, [value]) => {
    graphemeClusterBreak.fill(value, first, last + 1);
  });
  forEachEntry(await readUnicodeFile(version, 'extracted/DerivedGeneralCategory.txt'), (first, last, [value]) => {
    generalCategory.fill(value, first, last + 1);
  });
  forEachEntry(await readUnicodeFile(version, 'DerivedCoreProperties.txt'), (first, last, [property, value]) => {
    if (property === 'InCB') {
      indicConjunctBreak.fill(value, first, last + 1);
    }
  });
  forEachEntry(await readUnicodeFile(version, 'emoji/emoji-data.txt'), (first, last, [property]) => {
    if (property === 'Extended_Pictographic') {
      extendedPictographic.fill(true, first, last + 1);
    }
  });
  return { graphemeClusterBreak, generalCategory, indicConjunctBreak, extendedPictographic };
}

const data = [];
for (const version of versions) {
  data.push(await loadVersion(version));
}
const latest = data[data.length - 1];

function maskOf(predicate) {
  let mask = 0;
  for (let index = 0; index !== data.length; ++index) {
    if (predicate(data[index])) {
      mask |= 1 << index;
    }
  }
  return mask;
}

function check(condition, codePoint, message) {
  if (!condition) {
    throw new Error(`U+${codePoint.toString(16).toUpperCase()}: ${message}`);
  }
}

/** Code points per group, the ones of a group share the same behaviour regarding grapheme clusters */
const groups = new Map();
/** Code points not behaving the same way from one version to another, we cannot use them */
const unstable = [];

for (let codePoint = 0; codePoint !== numCodePoints; ++codePoint) {
  const category = latest.generalCategory[codePoint];
  if (category === 'Cn' || category === 'Cs') {
    continue; // not assigned (including non-characters) or surrogate
  }
  const breaks = data.map((d) => d.graphemeClusterBreak[codePoint]);
  const pictographic = maskOf((d) => d.extendedPictographic[codePoint]);
  const consonant = maskOf((d) => d.indicConjunctBreak[codePoint] === 'Consonant');
  const linker = maskOf((d) => d.indicConjunctBreak[codePoint] === 'Linker');
  const transparent = linker | maskOf((d) => d.indicConjunctBreak[codePoint] === 'Extend');
  const extend = maskOf((d) => d.graphemeClusterBreak[codePoint] === 'Extend');

  let group;
  if (breaks.every((value) => value === 'Extend' || value === 'SpacingMark' || value === 'ZWJ')) {
    // Always attached to the code point coming before it, whatever the version
    check(pictographic === 0 && consonant === 0, codePoint, 'unexpected mark');
    check((breaks[0] === 'ZWJ') === (codePoint === 0x200d), codePoint, 'unexpected ZWJ');
    group = `mark:${extend}:${transparent}:${linker}`;
  } else if (breaks.some((value) => value !== breaks[0])) {
    unstable.push(codePoint);
    continue;
  } else if (breaks[0] === 'Other') {
    check(transparent === 0 && (pictographic === 0 || consonant === 0), codePoint, 'unexpected base');
    group = `base:${pictographic}:${consonant}`;
  } else {
    check(pictographic === 0 && consonant === 0 && transparent === 0, codePoint, `unexpected ${breaks[0]}`);
    group = breaks[0];
  }
  if (!groups.has(group)) {
    groups.set(group, []);
  }
  groups.get(group).push(codePoint);
}

/** Encode sorted code points as ranges: for each range, the gap separating it from the previous one and its length, in base 36 */
function encode(codePoints) {
  const encoded = [];
  let previousLast = -1;
  for (let index = 0; index !== codePoints.length;) {
    const first = codePoints[index];
    let last = first;
    while (codePoints[++index] === last + 1) {
      ++last;
    }
    encoded.push((first - previousLast - 1).toString(36), (last - first).toString(36));
    previousLast = last;
  }
  return encoded.join('.');
}

function takeGroup(name) {
  const codePoints = groups.get(name);
  if (codePoints === undefined) {
    throw new Error(`No code point for the group ${name}`);
  }
  groups.delete(name);
  return codePoints;
}

/** Put the value on the same line as its label when it fits, on the next one otherwise: the way our formatter would do it */
function layOut(indent, label, value) {
  const line = `${indent}${label} ${value}`;
  return line.length <= 120 ? line : `${indent}${label}\n${indent}  ${value}`;
}

/** Declare an exported set of code points */
function declareSet(name, codePoints) {
  return layOut('', `export const ${name}: string =`, `'${encode(codePoints)}';`);
}

/** Declare the entries of an exported array for all the groups starting by a prefix, the groups are named prefix:mask:mask... */
function declareEntries(prefix, maskNames) {
  const entries = [];
  for (const name of [...groups.keys()].sort()) {
    if (name.startsWith(prefix)) {
      const masks = name.substring(prefix.length).split(':');
      const properties = [
        ...maskNames.map((maskName, index) => `    ${maskName}: ${masks[index]},`),
        layOut('    ', 'codePoints:', `'${encode(takeGroup(name))}',`),
      ];
      entries.push(`  {\n${properties.join('\n')}\n  },`);
    }
  }
  return entries.join('\n');
}

// The following ones are directly handled by the code, we just confirm they are the ones we expect
function checkHardcoded(name, expected) {
  const codePoints = takeGroup(name);
  if (codePoints.length !== expected.length || codePoints.some((codePoint, index) => codePoint !== expected[index])) {
    throw new Error(`Unexpected code points for the group ${name}`);
  }
}
const precomposedSyllables = Array.from({ length: 11172 }, (_, index) => 0xac00 + index);
checkHardcoded('CR', [0x0d]);
checkHardcoded('LF', [0x0a]);
checkHardcoded(
  'LV',
  precomposedSyllables.filter((codePoint) => (codePoint - 0xac00) % 28 === 0),
);
checkHardcoded(
  'LVT',
  precomposedSyllables.filter((codePoint) => (codePoint - 0xac00) % 28 !== 0),
);

const content = `// This file has been generated by scripts/generate-data.mjs, do not edit it by hand.
// It has been built out of the Unicode Character Database for versions: ${versions.join(', ')}.
//
// Sets of code points are encoded as a list of ranges. Each range is made of two numbers in base 36:
// the number of code points between the previous range and this one, and the length of this range minus one.
//
// Masks have one bit per version: bit N is set when the property is true for the N-th version.

/** Mask with one bit set for each of the ${versions.length} versions */
export const everyVersion: number = 0b${everyVersion.toString(2)};

/** Code points with Grapheme_Cluster_Break=Control */
${declareSet('controls', takeGroup('Control'))}

/** Code points with Grapheme_Cluster_Break=Prepend */
${declareSet('prepends', takeGroup('Prepend'))}

/** Code points with Grapheme_Cluster_Break=Regional_Indicator */
${declareSet('regionalIndicators', takeGroup('Regional_Indicator'))}

/** Code points with Grapheme_Cluster_Break=L */
${declareSet('leadingJamos', takeGroup('L'))}

/** Code points with Grapheme_Cluster_Break=V */
${declareSet('vowelJamos', takeGroup('V'))}

/** Code points with Grapheme_Cluster_Break=T */
${declareSet('trailingJamos', takeGroup('T'))}

/**
 * Code points with Grapheme_Cluster_Break=Other, they start a new grapheme.
 * They are grouped by: versions with Extended_Pictographic and versions with Indic_Conjunct_Break=Consonant.
 */
export const bases: { pictographic: number; consonant: number; codePoints: string }[] = [
${declareEntries('base:', ['pictographic', 'consonant'])}
];

/**
 * Code points with Grapheme_Cluster_Break being one of Extend, SpacingMark or ZWJ, they extend the grapheme coming before them.
 * They are grouped by: versions with Grapheme_Cluster_Break=Extend, versions with Indic_Conjunct_Break being Extend or Linker
 * and versions with Indic_Conjunct_Break=Linker.
 */
export const marks: { extend: number; transparent: number; linker: number; codePoints: string }[] = [
${declareEntries('mark:', ['extend', 'transparent', 'linker'])}
];
`;

if (groups.size !== 0) {
  throw new Error(`Some groups have not been used: ${[...groups.keys()].join(', ')}`);
}
mkdirSync(join(outputPath, '..'), { recursive: true });
writeFileSync(outputPath, content);
console.log(`Generated ${outputPath}`);
console.log(`Ignored ${unstable.length} code points not behaving the same way for all versions`);
