import { string } from 'fast-check';
import type { Arbitrary } from 'fast-check';
import { unicode } from '@fast-check/unicode';

// unicode alone produces a single grapheme
export const grapheme: Arbitrary<string> = unicode();

// unicode can be used as unit for string
export const text: Arbitrary<string> = string({ unit: unicode() });
