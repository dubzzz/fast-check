import type { Arbitrary } from '../../../check/arbitrary/definition/Arbitrary.js';
import { oneof } from '../../oneof.js';
import { mapToConstant } from '../../mapToConstant.js';
import { string } from '../../string.js';
import { assertUnmappable } from '../helpers/SharedUnmapperError.js';

const lowerCaseMapper = { num: 26, build: (v: number) => String.fromCharCode(v + 0x61) };

const upperCaseMapper = { num: 26, build: (v: number) => String.fromCharCode(v + 0x41) };

const numericMapper = { num: 10, build: (v: number) => String.fromCharCode(v + 0x30) };

function percentCharArbMapper(c: string): string {
  const encoded = encodeURIComponent(c);
  return c !== encoded ? encoded : `%${c.charCodeAt(0).toString(16)}`; // always %xy / no %x or %xyz
}
// Percent-encoded UTF-8 bytes of exactly one code point, as defined by RFC 3629 (hexadecimal digits in any case):
//   UTF8-1 = 00-7F
//   UTF8-2 = C2-DF tail
//   UTF8-3 = E0 A0-BF tail / E1-EC 2tail / ED 80-9F tail / EE-EF 2tail
//   UTF8-4 = F0 90-BF 2tail / F1-F3 3tail / F4 80-8F 2tail
//   tail   = 80-BF
const percentEncodedCodePointRegex =
  /^%(?:[0-7][0-9a-f]|(?:c[2-9a-f]|d[0-9a-f])%[89ab][0-9a-f]|(?:e0%[ab]|e[1-9a-cef]%[89ab]|ed%[89])[0-9a-f]%[89ab][0-9a-f]|(?:f0%[9ab]|f[1-3]%[89ab]|f4%8)[0-9a-f](?:%[89ab][0-9a-f]){2})$/i;

function percentCharArbUnmapper(value: unknown): string {
  assertUnmappable(typeof value === 'string');
  if (!value.includes('%')) {
    return value; // decodeURIComponent would return it unchanged
  }
  // Once decoded, the value has to be a single code point: it can only be the escape sequence of one code point.
  // Checking it upfront spares decodeURIComponent from building a URIError for each malformed or incomplete sequence.
  assertUnmappable(percentEncodedCodePointRegex.test(value));
  return decodeURIComponent(value);
}

const percentCharArb = () =>
  string({ unit: 'binary', minLength: 1, maxLength: 1 }).map(percentCharArbMapper, percentCharArbUnmapper);

let lowerAlphaArbitrary: Arbitrary<string> | undefined = undefined;

export function getOrCreateLowerAlphaArbitrary(): Arbitrary<string> {
  if (lowerAlphaArbitrary === undefined) {
    lowerAlphaArbitrary = mapToConstant(lowerCaseMapper);
  }
  return lowerAlphaArbitrary;
}

let lowerAlphaNumericArbitraries: Map<string, Arbitrary<string>> | undefined = undefined;

export function getOrCreateLowerAlphaNumericArbitrary(others: string): Arbitrary<string> {
  if (lowerAlphaNumericArbitraries === undefined) {
    lowerAlphaNumericArbitraries = new Map();
  }
  let match = lowerAlphaNumericArbitraries.get(others);
  if (match === undefined) {
    match = mapToConstant(lowerCaseMapper, numericMapper, {
      num: others.length,
      build: (v) => others[v],
    });
    lowerAlphaNumericArbitraries.set(others, match);
  }
  return match;
}

function buildAlphaNumericArbitrary(others: string): Arbitrary<string> {
  return mapToConstant(lowerCaseMapper, upperCaseMapper, numericMapper, {
    num: others.length,
    build: (v) => others[v],
  });
}

let alphaNumericPercentArbitraries: Map<string, Arbitrary<string>> | undefined = undefined;

export function getOrCreateAlphaNumericPercentArbitrary(others: string): Arbitrary<string> {
  if (alphaNumericPercentArbitraries === undefined) {
    alphaNumericPercentArbitraries = new Map();
  }
  let match = alphaNumericPercentArbitraries.get(others);
  if (match === undefined) {
    match = oneof(
      { weight: 10, arbitrary: buildAlphaNumericArbitrary(others) },
      { weight: 1, arbitrary: percentCharArb() },
    );
    alphaNumericPercentArbitraries.set(others, match);
  }
  return match;
}
