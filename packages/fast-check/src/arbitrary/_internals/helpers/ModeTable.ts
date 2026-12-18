import type { Random } from '../../../random/generator/Random.js';

/**
 * Build one value for a mode
 *
 * @param mrng - Random number generator, only for the non-categorical parts of the value
 * @param position - Number uniformly taken in range 0 (included) to 1 (excluded), source of any categorical choice needed by the mode
 * @param range - What the mode has to know about the requester: mostly the range of values it accepts
 * @returns The value or `undefined` if the mode has no value for this range
 */
export type ModeGenerator<TRange> = (mrng: Random, position: number, range: TRange) => number | undefined;

/**
 * One of the kinds of biased values an arbitrary can produce:
 * either a constant value (accepted or not by the range) or a generator of values
 */
export type Mode<TRange> =
  | {
      /** Weight of the mode relatively to the other modes of the table */
      weight: number;
      /** Constant value of the mode */
      value: number;
    }
  | {
      /** Weight of the mode relatively to the other modes of the table */
      weight: number;
      /** Generator of values for the mode */
      generate: ModeGenerator<TRange>;
    };

/**
 * Split the range 0 (included) to 1 (excluded) into numBuckets buckets of equal size
 * and extract the one containing position
 *
 * @param position - Number in range 0 (included) to 1 (excluded)
 * @param numBuckets - Strictly positive integer
 * @returns Index of the bucket: between 0 (included) and numBuckets (excluded)
 */
export function bucketOf(position: number, numBuckets: number): number {
  const bucket = Math.floor(position * numBuckets);
  return bucket < numBuckets ? bucket : numBuckets - 1;
}

/** Number of slices of the range 0 (included) to 1 (excluded) knowing the first mode they overlap with */
const numSlices = 256;

/** Factor applied to a position to derive another position not correlated to the first one */
const scrambleFactor = 251;

/**
 * Table of modes shared by all the instances of an arbitrary, whatever their constraints.
 * Values are numbers: the arbitrary maps them to its own values if needed.
 *
 * Each mode owns a part of the range 0 (included) to 1 (excluded) whose length is proportional to its weight.
 * The last part of the range belongs to the legacy mode: the one asking to rely on the biased values of the underlying arbitrary.
 */
export class ModeTable<TRange> {
  /** The mode at index owns the selectors from starts[index] (included) to starts[index + 1] (excluded) */
  private readonly starts: number[] = [];
  /** Generator of the mode at index, undefined for constant modes */
  private readonly generators: (ModeGenerator<TRange> | undefined)[] = [];
  /** Value of the mode at index, only meaningful for constant modes */
  private readonly constants: number[] = [];
  /** For each slice of selectors, the index of the mode owning the first selector of the slice */
  private readonly firstModeOfSlices: number[] = [];
  /** Selectors greater or equal to this value belong to the legacy mode */
  private readonly legacyStart: number;

  /**
   * @param modes - Modes of the table
   * @param legacyWeight - Weight of the legacy mode relatively to the modes of the table
   * @param isAccepted - Tell whether or not a constant value belongs to the range
   * @param fallback - Table to be used whenever the selected mode has no value for the range, legacy mode if not specified
   */
  constructor(
    modes: Mode<TRange>[],
    legacyWeight: number,
    private readonly isAccepted: (value: number, range: TRange) => boolean,
    private readonly fallback: ModeTable<TRange> | undefined,
  ) {
    let totalWeight = legacyWeight;
    for (const mode of modes) {
      totalWeight += mode.weight;
    }
    let cumulatedWeight = 0;
    for (const mode of modes) {
      this.starts.push(cumulatedWeight / totalWeight);
      if ('generate' in mode) {
        this.generators.push(mode.generate);
        this.constants.push(0);
      } else {
        this.generators.push(undefined);
        this.constants.push(mode.value);
      }
      cumulatedWeight += mode.weight;
    }
    this.legacyStart = cumulatedWeight / totalWeight;
    this.starts.push(this.legacyStart);
    for (let slice = 0, index = 0; slice !== numSlices; ++slice) {
      while (index + 1 < this.starts.length && this.starts[index + 1] <= slice / numSlices) {
        ++index;
      }
      this.firstModeOfSlices.push(index);
    }
  }

  /**
   * Build one biased value
   *
   * @param mrng - Random number generator
   * @param selector - Number uniformly taken in range 0 (included) to 1 (excluded), it tells which mode has to be used and the position inside this mode
   * @param range - Range to be forwarded to the modes
   * @returns The biased value or `undefined` to rely on the biased values of the underlying arbitrary (legacy mode)
   */
  next(mrng: Random, selector: number, range: TRange): number | undefined {
    if (!(selector < this.legacyStart)) {
      return undefined;
    }
    const starts = this.starts;
    let index = this.firstModeOfSlices[Math.floor(selector * numSlices)];
    while (starts[index + 1] <= selector) {
      ++index;
    }
    const start = starts[index];
    const rawPosition = (selector - start) / (starts[index + 1] - start);
    // position may be slightly off due to rounding errors
    const position = rawPosition < 1 ? rawPosition : 1 - Number.EPSILON;
    const generator = this.generators[index];
    let value: number | undefined;
    if (generator !== undefined) {
      value = generator(mrng, position, range);
    } else {
      const constant = this.constants[index];
      value = this.isAccepted(constant, range) ? constant : undefined;
    }
    if (value !== undefined || this.fallback === undefined) {
      return value;
    }
    // The mode has no value for this range: its weight goes to the modes of the fallback table.
    // The mode may have used position to decide not to produce any value: we move to an unrelated position.
    const scrambledPosition = position * scrambleFactor;
    return this.fallback.next(mrng, scrambledPosition - Math.floor(scrambledPosition), range);
  }
}
