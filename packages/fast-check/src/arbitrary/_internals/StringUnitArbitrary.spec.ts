import { describe, it, expect } from 'vitest';
import {
  asciiAutonomousGraphemeRanges,
  asciiGraphemeStringUnit,
  binaryStringUnit,
  stringUnit,
} from './StringUnitArbitrary.js';
import {
  asciiAlphabetRanges,
  autonomousDecomposableGraphemeRanges,
  autonomousGraphemeRanges,
} from './data/GraphemeRanges.js';
import { intersectGraphemeRanges } from './helpers/GraphemeRangesHelpers.js';

describe('asciiAutonomousGraphemeRanges', () => {
  it('should be the intersection of the ascii alphabet with the autonomous graphemes', () => {
    // Arrange / Act
    const expected = intersectGraphemeRanges(asciiAlphabetRanges, autonomousGraphemeRanges);

    // Assert
    expect(asciiAutonomousGraphemeRanges).toEqual(expected);
  });

  it('should not miss any decomposable grapheme', () => {
    // Arrange / Act
    const decomposable = intersectGraphemeRanges(asciiAlphabetRanges, autonomousDecomposableGraphemeRanges);

    // Assert
    expect(decomposable).toEqual([]);
  });
});

describe('stringUnit', () => {
  it.each`
    type           | alphabet
    ${'grapheme'}  | ${'full'}
    ${'grapheme'}  | ${'ascii'}
    ${'composite'} | ${'full'}
    ${'composite'} | ${'ascii'}
    ${'binary'}    | ${'full'}
    ${'binary'}    | ${'ascii'}
  `('should cache the unit for type=$type and alphabet=$alphabet', ({ type, alphabet }) => {
    // Arrange / Act
    const first = stringUnit(type, alphabet);
    const second = stringUnit(type, alphabet);

    // Assert
    expect(second).toBe(first);
  });

  it('should share the instance of asciiGraphemeStringUnit for grapheme-ascii', () => {
    // Arrange / Act / Assert
    expect(stringUnit('grapheme', 'ascii')).toBe(asciiGraphemeStringUnit());
  });

  it.each`
    alphabet
    ${'full'}
    ${'ascii'}
  `('should share the instance of binaryStringUnit for binary units on $alphabet', ({ alphabet }) => {
    // Arrange / Act / Assert
    expect(stringUnit('binary', alphabet)).toBe(binaryStringUnit(alphabet));
  });
});
