import { assert, property } from 'fast-check';
import { unicode } from '@fast-check/unicode';

const segmenter = new Intl.Segmenter();
await assert(property(unicode(), (grapheme) => [...segmenter.segment(grapheme)].length === 1));
