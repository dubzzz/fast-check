/** Maximal number of keys of a generation: a {@link ShrinkCache} keeps one or two generations of keys */
const MaxKeysPerGeneration = 512;

/**
 * Keys of the values already known not to fail while shrinking (see `structuralKey`)
 *
 * Only the keys used recently are kept, so that the memory stays bounded whatever the number of values tried: between
 * 512 and 1024 of them. Values whose key got forgotten will just be executed again.
 */
export class ShrinkCache {
  // Keys added or used since the last change of generation, and the ones of the generation before
  private recentKeys = new Set<number>();
  private olderKeys = new Set<number>();

  /** Is the value having this key known not to fail? */
  has(key: number): boolean {
    if (this.recentKeys.has(key)) {
      return true;
    }
    if (!this.olderKeys.has(key)) {
      return false;
    }
    this.add(key); // used again: it survives one more change of generation
    return true;
  }

  /** Remember that the value having this key did not fail */
  add(key: number): void {
    if (this.recentKeys.size === MaxKeysPerGeneration) {
      this.olderKeys = this.recentKeys;
      this.recentKeys = new Set();
    }
    this.recentKeys.add(key);
  }
}
