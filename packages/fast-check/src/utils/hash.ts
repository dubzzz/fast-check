const safeInt32Array = Int32Array;

let crc32Table: Int32Array | undefined = undefined;
function buildCrc32Table(): Int32Array {
  // CRC-32 is linear (table[a ^ b] = table[a] ^ table[b]): compute the entries at powers of two, XOR them for the others
  const table = new safeInt32Array(256);
  let c = 0xedb88320; // table[128]
  for (let i = 128; i !== 0; i >>>= 1) {
    for (let j = 0; j !== 256; j += i << 1) {
      table[i + j] = c ^ table[j];
    }
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; // table[i >>> 1]
  }
  return table;
}

/**
 * CRC-32 based hash function
 *
 * Used internally by fast-check in {@link func}, {@link compareFunc} or even {@link compareBooleanFunc}.
 *
 * @param repr - String value to be hashed
 *
 * @remarks Since 2.1.0
 * @public
 */
export function hash(repr: string): number {
  // Based on https://github.com/SheetJS/js-crc32/blob/master/crc32.js
  // and https://msdn.microsoft.com/en-us/library/dd905031.aspx
  const table = crc32Table !== undefined ? crc32Table : (crc32Table = buildCrc32Table());
  let crc = 0xffffffff;
  for (let idx = 0; idx < repr.length; ++idx) {
    const c = repr.charCodeAt(idx);
    if (c < 0x80) {
      crc = table[(crc & 0xff) ^ c] ^ (crc >> 8);
    } else if (c < 0x800) {
      crc = table[(crc & 0xff) ^ (192 | ((c >> 6) & 31))] ^ (crc >> 8);
      crc = table[(crc & 0xff) ^ (128 | (c & 63))] ^ (crc >> 8);
    } else if (c >= 0xd800 && c < 0xe000) {
      const cNext = repr.charCodeAt(++idx);
      if (c >= 0xdc00 || cNext < 0xdc00 || cNext > 0xdfff || Number.isNaN(cNext)) {
        // invalid surrogate pair => <ef bf bd> with Buffer.from
        idx -= 1;
        crc = table[(crc & 0xff) ^ 0xef] ^ (crc >> 8);
        crc = table[(crc & 0xff) ^ 0xbf] ^ (crc >> 8);
        crc = table[(crc & 0xff) ^ 0xbd] ^ (crc >> 8);
      } else {
        // (c, cNext) is a valid surrogate pair: [0xd800-0xdbff][0xdc00-0xdfff]
        const c1 = (c & 1023) + 64;
        const c2 = cNext & 1023;
        crc = table[(crc & 0xff) ^ (240 | ((c1 >> 8) & 7))] ^ (crc >> 8);
        crc = table[(crc & 0xff) ^ (128 | ((c1 >> 2) & 63))] ^ (crc >> 8);
        crc = table[(crc & 0xff) ^ (128 | ((c2 >> 6) & 15) | ((c1 & 3) << 4))] ^ (crc >> 8);
        crc = table[(crc & 0xff) ^ (128 | (c2 & 63))] ^ (crc >> 8);
      }
    } else {
      crc = table[(crc & 0xff) ^ (224 | ((c >> 12) & 15))] ^ (crc >> 8);
      crc = table[(crc & 0xff) ^ (128 | ((c >> 6) & 63))] ^ (crc >> 8);
      crc = table[(crc & 0xff) ^ (128 | (c & 63))] ^ (crc >> 8);
    }
  }
  return (crc | 0) + 0x80000000;
}
