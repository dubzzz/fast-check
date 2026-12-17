// Read the emoji sequences listed by Unicode for the Unicode version of the running Node (process.versions.unicode),
// so that they match what its regex engine knows about.

export const unicodeVersion = process.versions.unicode; // eg.: 17.0

async function download(file) {
  const urls = [
    `https://www.unicode.org/Public/${unicodeVersion}.0/emoji/${file}`, // Unicode 17.0 and later
    `https://www.unicode.org/Public/emoji/${unicodeVersion}/${file}`, // Unicode 16.0 and earlier
  ];
  for (const url of urls) {
    const response = await fetch(url);
    if (response.ok) return response.text();
  }
  throw new Error(`Cannot download ${file} for Unicode ${unicodeVersion}`);
}

/**
 * Map each property of strings to its sequences, RGI_Emoji being the union of all the others.
 * Lines are "<code points> ; <property> ; <name> # <comment>", where <code points> is either
 * a sequence like "1F468 200D 2764 FE0F 200D 1F468" or a range of single code points like "231A..231B".
 */
export async function readEmojiSequences() {
  const sequences = new Map([['RGI_Emoji', new Set()]]);
  for (const file of ['emoji-sequences.txt', 'emoji-zwj-sequences.txt']) {
    for (const line of (await download(file)).split('\n')) {
      const [codePoints, property] = line
        .split('#')[0]
        .split(';')
        .map((part) => part.trim());
      if (!property) continue;
      const [from, to] = codePoints.split('..').map((cp) => parseInt(cp, 16));
      const values = codePoints.includes('..')
        ? Array.from({ length: to - from + 1 }, (_, i) => String.fromCodePoint(from + i))
        : [String.fromCodePoint(...codePoints.split(' ').map((cp) => parseInt(cp, 16)))];
      if (!sequences.has(property)) sequences.set(property, new Set());
      for (const value of values) {
        sequences.get(property).add(value);
        sequences.get('RGI_Emoji').add(value);
      }
    }
  }
  return sequences;
}
