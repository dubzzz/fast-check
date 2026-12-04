import type { Arbitrary } from "../../check/arbitrary/definition/Arbitrary.js";
import { mapToConstant } from "../mapToConstant.js";
import { nat } from "../nat.js";
import type { GraphemeRange } from "./data/GraphemeRanges.js";
import {
  asciiAlphabetRanges,
  autonomousDecomposableGraphemeRanges,
  autonomousGraphemeRanges,
  fullAlphabetRanges,
} from "./data/GraphemeRanges.js";
import type { GraphemeRangeEntry } from "./helpers/GraphemeRangesHelpers.js";
import {
  convertGraphemeRangeToMapToConstantEntry,
  convertGraphemeRangeToNfdMapToConstantEntry,
  intersectGraphemeRanges,
} from "./helpers/GraphemeRangesHelpers.js";
import { indexToCodePointRangesUnmapperFor } from "./mappers/IndexToCodePointRanges.js";
import { indexToMappedConstantMapperFor } from "./mappers/IndexToMappedConstant.js";

type StringUnitType = "grapheme" | "composite" | "binary";
type StringUnitAlphabet = "full" | "ascii";
type StringUnitMapKey = `${StringUnitType}:${StringUnitAlphabet}`;

/**
 * Caching all already instanciated variations of stringUnit
 */
const registeredStringUnitInstancesMap: Partial<
  Record<StringUnitMapKey, Arbitrary<string>>
> = Object.create(null);

function getAlphabetRanges(alphabet: StringUnitAlphabet): GraphemeRange[] {
  switch (alphabet) {
    case "full":
      return fullAlphabetRanges;
    case "ascii":
      return asciiAlphabetRanges;
  }
}

function getOrCreateStringUnitInstance(
  type: StringUnitType,
  alphabet: StringUnitAlphabet,
): Arbitrary<string> {
  const key: StringUnitMapKey = `${type}:${alphabet}`;
  const registered = registeredStringUnitInstancesMap[key];
  if (registered !== undefined) {
    return registered;
  }
  const alphabetRanges = getAlphabetRanges(alphabet);
  const ranges =
    type === "binary"
      ? alphabetRanges
      : intersectGraphemeRanges(alphabetRanges, autonomousGraphemeRanges);
  const entries: GraphemeRangeEntry[] = [];
  for (let index = 0; index !== ranges.length; ++index) {
    entries.push(convertGraphemeRangeToMapToConstantEntry(ranges[index]));
  }
  if (type === "grapheme") {
    const decomposedRanges = intersectGraphemeRanges(
      alphabetRanges,
      autonomousDecomposableGraphemeRanges,
    );
    for (let index = 0; index !== decomposedRanges.length; ++index) {
      entries.push(
        convertGraphemeRangeToNfdMapToConstantEntry(decomposedRanges[index]),
      );
    }
  }
  const stringUnitInstance =
    type === "grapheme"
      ? mapToConstant(...entries)
      : nat({
          max: entries.reduce((acc, entry) => acc + entry.num, 0) - 1,
        }).map(
          indexToMappedConstantMapperFor(entries),
          indexToCodePointRangesUnmapperFor(ranges),
        );
  registeredStringUnitInstancesMap[key] = stringUnitInstance;
  return stringUnitInstance;
}

export function stringUnit(
  type: StringUnitType,
  alphabet: StringUnitAlphabet,
): Arbitrary<string> {
  return getOrCreateStringUnitInstance(type, alphabet);
}
