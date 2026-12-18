import type { Arbitrary } from '../../../check/arbitrary/definition/Arbitrary.js';
import { Value } from '../../../check/arbitrary/definition/Value.js';
import type { Random } from '../../../random/generator/Random.js';
import type { TextBiasData, TextBiasShape, TextBiasWeighting } from '../data/TextBiasData.js';
import { MaxLengthUpperBound } from '../helpers/MaxLengthFromMinLength.js';
import { tokenizeString } from '../helpers/TokenizeString.js';
import type { CustomArrayBias } from '../interfaces/CustomArrayBias.js';

/** Weighting of the biased branch in use (see TextBiasData) */
const ActiveWeighting: TextBiasWeighting = 'iid';

/** Share of the "legacy" biased content using an unbiased length (the rest uses a biased length) */
const LegacyUnbiasedLengthRatio = 2 / 3;

type TextBiasSlot =
  | { type: 'atom' | 'token'; entryIndex: number }
  | { type: 'shape'; shape: TextBiasShape }
  | { type: 'legacy' };

/**
 * Slots of the biased branch for some data. The table depends neither on the unit nor on the lengths: an entry (or a
 * shape) that the unit cannot produce or that does not fit into the lengths falls back to the legacy content when it
 * gets selected, so its share goes back to the legacy content and never to another entry.
 */
type TextBiasTable = {
  /** Cumulative upper bounds of the slots in [0, 1], the last one being exactly 1 */
  ends: number[];
  slots: TextBiasSlot[];
  /** Distinct texts of the entries (atoms and tokens) referenced by the slots */
  entries: string[];
};

/** What a unit can produce out of the data, filled lazily: only the entries that get selected are tokenized */
type TextBiasUnitCache = {
  /** Units of each entry: undefined when not computed yet, null when the unit cannot produce the entry */
  entries: (Value<string>[] | null | undefined)[];
  /** Whitespaces producible by the unit, each one made of a single unit (undefined when not computed yet) */
  whitespaces: Value<string>[] | undefined;
};

const tablePerData = new WeakMap<TextBiasData, TextBiasTable>();
const unitCachesPerData = new WeakMap<TextBiasData, WeakMap<Arbitrary<string>, TextBiasUnitCache>>();

function buildTable(data: TextBiasData): TextBiasTable {
  const slots: TextBiasSlot[] = [];
  const shares: number[] = [];
  const entries: string[] = [];
  const entryIndexes = new Map<string, number>();
  let usedShare = 0;
  const pushSlot = (slot: TextBiasSlot, slotShare: number) => {
    if (slotShare > 0) {
      slots.push(slot);
      shares.push(slotShare);
      usedShare += slotShare;
    }
  };
  for (const family of data.families) {
    for (const tier of family.tiers) {
      const entryShare = tier.share[ActiveWeighting] / tier.entries.length;
      for (const entry of tier.entries) {
        let entryIndex = entryIndexes.get(entry);
        if (entryIndex === undefined) {
          entryIndex = entries.length;
          entries.push(entry);
          entryIndexes.set(entry, entryIndex);
        }
        pushSlot({ type: family.kind, entryIndex }, entryShare);
      }
    }
  }
  for (const shape of Object.keys(data.shapes) as TextBiasShape[]) {
    pushSlot({ type: 'shape', shape }, data.shapes[shape][ActiveWeighting]);
  }
  pushSlot({ type: 'legacy' }, Math.max(0, 1 - usedShare));
  const ends: number[] = [];
  let cumulated = 0;
  for (const slotShare of shares) {
    cumulated += slotShare;
    ends.push(cumulated / usedShare);
  }
  ends[ends.length - 1] = 1;
  return { ends, slots, entries };
}

function tableFor(data: TextBiasData): TextBiasTable {
  const known = tablePerData.get(data);
  if (known !== undefined) {
    return known;
  }
  const table = buildTable(data);
  tablePerData.set(data, table);
  return table;
}

function unitCacheFor(unit: Arbitrary<string>, data: TextBiasData): TextBiasUnitCache {
  let cachesPerUnit = unitCachesPerData.get(data);
  if (cachesPerUnit === undefined) {
    cachesPerUnit = new WeakMap();
    unitCachesPerData.set(data, cachesPerUnit);
  }
  const known = cachesPerUnit.get(unit);
  if (known !== undefined) {
    return known;
  }
  const cache: TextBiasUnitCache = { entries: [], whitespaces: undefined };
  cachesPerUnit.set(unit, cache);
  return cache;
}

/** Split text into units of unit, or null when the unit cannot produce it */
function splitIntoUnits(unit: Arbitrary<string>, text: string): Value<string>[] | null {
  const units = tokenizeString(unit, text, 0, MaxLengthUpperBound);
  return units !== undefined && units.length !== 0 ? units.map((u) => new Value(u, undefined)) : null;
}

/** Same computation as the biased length of ArrayArbitrary */
function biasedMaxLength(minLength: number, maxLength: number): number {
  if (minLength === maxLength) {
    return minLength;
  }
  return minLength + Math.floor(Math.log(maxLength - minLength) / Math.log(2));
}

/** Maximal number of extra random units around a token or a padded content: short, as for biased lengths */
function shortExtraLength(available: number): number {
  return available <= 1 ? available : Math.floor(Math.log(available) / Math.log(2)) + 1;
}

/** Repetition of chunks of 2 or 3 units (at least twice) fitting into [minLength, maxLength], or undefined */
function repetitionsFor(chunkLength: number, minLength: number, maxLength: number): [number, number] | undefined {
  const minRepetitions = Math.max(2, Math.ceil(minLength / chunkLength));
  const maxRepetitions = Math.floor(maxLength / chunkLength);
  return minRepetitions <= maxRepetitions ? [minRepetitions, maxRepetitions] : undefined;
}

function isShapeApplicable(shape: TextBiasShape, minLength: number, maxLength: number, numWhitespaces: number) {
  switch (shape) {
    case 'blank':
      return numWhitespaces !== 0 && maxLength >= 1;
    case 'padded':
      return numWhitespaces !== 0 && maxLength >= 2;
    case 'repeatedUnit':
      return maxLength >= 2;
    case 'repeatedChunk':
      return (
        repetitionsFor(2, minLength, maxLength) !== undefined || repetitionsFor(3, minLength, maxLength) !== undefined
      );
    case 'maxLength':
      return maxLength >= 1;
  }
}

/**
 * Biased branch of string: special text content (atoms, tokens spliced into random content, shapes) driven by data.
 * The position of the selector inside the slot of an entry drives the sub-choices of this entry.
 */
export class TextBias implements CustomArrayBias<string> {
  private table: TextBiasTable | undefined = undefined;
  private unitCache: TextBiasUnitCache | undefined = undefined;

  constructor(
    private readonly unit: Arbitrary<string>,
    private readonly data: TextBiasData,
  ) {}

  private unitsOf(entryIndex: number, table: TextBiasTable, unitCache: TextBiasUnitCache): Value<string>[] | null {
    const known = unitCache.entries[entryIndex];
    if (known !== undefined) {
      return known;
    }
    const units = splitIntoUnits(this.unit, table.entries[entryIndex]);
    unitCache.entries[entryIndex] = units;
    return units;
  }

  private whitespacesOf(unitCache: TextBiasUnitCache): Value<string>[] {
    const known = unitCache.whitespaces;
    if (known !== undefined) {
      return known;
    }
    const whitespaces: Value<string>[] = [];
    for (const whitespace of this.data.whitespaces) {
      const units = splitIntoUnits(this.unit, whitespace);
      if (units !== null && units.length === 1) {
        whitespaces.push(units[0]);
      }
    }
    unitCache.whitespaces = whitespaces;
    return whitespaces;
  }

  private pushRandomUnits(items: Value<string>[], count: number, mrng: Random, biasFactor: number): void {
    for (let index = 0; index !== count; ++index) {
      items.push(this.unit.generate(mrng, biasFactor));
    }
  }

  private pushWhitespaces(items: Value<string>[], count: number, mrng: Random, whitespaces: Value<string>[]): void {
    for (let index = 0; index !== count; ++index) {
      // The first whitespace gets about half of the draws, the others share the rest
      const whitespaceIndex =
        whitespaces.length === 1 ? 0 : mrng.nextInt(1 - whitespaces.length, whitespaces.length - 1);
      items.push(whitespaces[whitespaceIndex < 0 ? 0 : whitespaceIndex]);
    }
  }

  private generateLegacy(
    position: number,
    mrng: Random,
    biasFactor: number,
    minLength: number,
    maxLength: number,
  ): Value<string>[] {
    // Biased units, with an unbiased length (first two thirds of the slot) or a biased length (last third)
    const biasedLength = position >= LegacyUnbiasedLengthRatio;
    const length = mrng.nextInt(minLength, biasedLength ? biasedMaxLength(minLength, maxLength) : maxLength);
    const items: Value<string>[] = [];
    this.pushRandomUnits(items, length, mrng, biasFactor);
    return items;
  }

  private generateToken(
    units: Value<string>[],
    position: number,
    mrng: Random,
    biasFactor: number,
    minLength: number,
    maxLength: number,
  ): Value<string>[] {
    // The last quarter of the slot puts the token twice in a row (when it fits)
    const twice = position >= 0.75 && 2 * units.length <= maxLength;
    const tokenLength = twice ? 2 * units.length : units.length;
    // A few random units around the token (more when minLength requires it)
    const lowestLength = Math.max(minLength, tokenLength);
    const length = mrng.nextInt(lowestLength, lowestLength + shortExtraLength(maxLength - lowestLength));
    const startIndex = mrng.nextInt(0, length - tokenLength);
    const items: Value<string>[] = [];
    this.pushRandomUnits(items, startIndex, mrng, biasFactor);
    items.push(...units);
    if (twice) {
      items.push(...units);
    }
    this.pushRandomUnits(items, length - tokenLength - startIndex, mrng, biasFactor);
    return items;
  }

  /** Build the shape, or undefined when the shape cannot be built for this unit and these lengths */
  private generateShape(
    shape: TextBiasShape,
    position: number,
    mrng: Random,
    biasFactor: number,
    minLength: number,
    maxLength: number,
    unitCache: TextBiasUnitCache,
  ): Value<string>[] | undefined {
    const whitespaces = shape === 'blank' || shape === 'padded' ? this.whitespacesOf(unitCache) : [];
    if (!isShapeApplicable(shape, minLength, maxLength, whitespaces.length)) {
      return undefined;
    }
    const items: Value<string>[] = [];
    switch (shape) {
      case 'blank': {
        // 1 whitespace (50%), 2 (25%), 3 (15%), as many as possible (10%)
        const requested = position < 0.5 ? 1 : position < 0.75 ? 2 : position < 0.9 ? 3 : maxLength;
        const count = Math.min(Math.max(requested, minLength, 1), maxLength);
        this.pushWhitespaces(items, count, mrng, whitespaces);
        return items;
      }
      case 'padded': {
        // Leading (40%), trailing (40%) or both (20%); two whitespaces instead of one on the last quarter of each
        const side = position < 0.4 ? 'leading' : position < 0.8 ? 'trailing' : 'both';
        const subPosition =
          side === 'leading' ? position / 0.4 : side === 'trailing' ? (position - 0.4) / 0.4 : (position - 0.8) / 0.2;
        let width = subPosition >= 0.75 ? 2 : 1;
        let numSides = side === 'both' ? 2 : 1;
        if (maxLength - numSides * width < 1) {
          width = 1;
          numSides = maxLength - numSides >= 1 ? numSides : 1;
        }
        const padLength = numSides * width;
        // At least two units of content when possible (the value is not blank and has at least 3 units), a few more
        // when possible (more when minLength requires it)
        const minContentLength = maxLength - padLength >= 2 ? 2 : 1;
        const lowestContentLength = Math.max(minContentLength, minLength - padLength);
        const contentLength = mrng.nextInt(
          lowestContentLength,
          lowestContentLength + shortExtraLength(maxLength - padLength - lowestContentLength),
        );
        const leadingWidth = side === 'trailing' ? 0 : width;
        this.pushWhitespaces(items, leadingWidth, mrng, whitespaces);
        this.pushRandomUnits(items, contentLength, mrng, biasFactor);
        this.pushWhitespaces(items, padLength - leadingWidth, mrng, whitespaces);
        return items;
      }
      case 'repeatedUnit': {
        // Uniform number of repetitions in [3, maxLength] (or [2, maxLength] when 3 does not fit)
        const lowest = Math.max(minLength, maxLength >= 3 ? 3 : 2);
        const count = lowest + Math.floor(position * (maxLength - lowest + 1));
        const unitValue = this.unit.generate(mrng, biasFactor);
        for (let index = 0; index !== count; ++index) {
          items.push(unitValue);
        }
        return items;
      }
      case 'repeatedChunk': {
        // Chunks of 2 units (60%) or 3 units (40%), falling back to the other size when it does not fit
        const preferred = position < 0.6 ? 2 : 3;
        const other = preferred === 2 ? 3 : 2;
        const preferredRepetitions = repetitionsFor(preferred, minLength, maxLength);
        const chunkLength = preferredRepetitions !== undefined ? preferred : other;
        // oxlint-disable-next-line typescript/no-non-null-assertion
        const [minRepetitions, maxRepetitions] = preferredRepetitions ?? repetitionsFor(other, minLength, maxLength)!;
        const repetitions = mrng.nextInt(minRepetitions, maxRepetitions);
        this.pushRandomUnits(items, chunkLength, mrng, biasFactor);
        for (let repetition = 1; repetition !== repetitions; ++repetition) {
          for (let index = 0; index !== chunkLength; ++index) {
            items.push(items[index]);
          }
        }
        return items;
      }
      case 'maxLength': {
        this.pushRandomUnits(items, maxLength, mrng, biasFactor);
        return items;
      }
    }
  }

  generateItems(
    mrng: Random,
    selector: number,
    biasFactor: number,
    minLength: number,
    maxGeneratedLength: number,
  ): Value<string>[] {
    let table = this.table;
    let unitCache = this.unitCache;
    if (table === undefined || unitCache === undefined) {
      table = tableFor(this.data);
      unitCache = unitCacheFor(this.unit, this.data);
      this.table = table;
      this.unitCache = unitCache;
    }
    const ends = table.ends;
    // Binary search of the first slot whose end is strictly greater than the selector
    let low = 0;
    let high = ends.length - 1;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (ends[middle] > selector) {
        high = middle;
      } else {
        low = middle + 1;
      }
    }
    const start = low === 0 ? 0 : ends[low - 1];
    const end = ends[low];
    const rawPosition = end > start ? (selector - start) / (end - start) : 0;
    const position = rawPosition < 1 ? rawPosition : 0.9999999999999999; // position of the selector inside the slot
    const slot = table.slots[low];
    switch (slot.type) {
      case 'atom': {
        const units = this.unitsOf(slot.entryIndex, table, unitCache);
        if (units !== null && minLength <= units.length && units.length <= maxGeneratedLength) {
          return units.slice();
        }
        break;
      }
      case 'token': {
        const units = this.unitsOf(slot.entryIndex, table, unitCache);
        if (units !== null && units.length <= maxGeneratedLength) {
          return this.generateToken(units, position, mrng, biasFactor, minLength, maxGeneratedLength);
        }
        break;
      }
      case 'shape': {
        const items = this.generateShape(
          slot.shape,
          position,
          mrng,
          biasFactor,
          minLength,
          maxGeneratedLength,
          unitCache,
        );
        if (items !== undefined) {
          return items;
        }
        break;
      }
      case 'legacy':
        break;
    }
    // The legacy content: its own slot, or an entry or a shape not usable for this unit and these lengths
    return this.generateLegacy(position, mrng, biasFactor, minLength, maxGeneratedLength);
  }
}
