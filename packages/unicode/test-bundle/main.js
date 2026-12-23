const { assert, property } = require('fast-check');
const { unicode } = require('@fast-check/unicode');

const segmenter = new Intl.Segmenter();
assert(property(unicode(), (grapheme) => [...segmenter.segment(grapheme)].length === 1));
