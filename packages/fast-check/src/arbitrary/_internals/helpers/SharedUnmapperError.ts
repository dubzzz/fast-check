// Shared by all built-in unmappers: some paths reject a lot of values (eg.: building a string on top of a custom unit)
// and building one Error per rejection is costly. The error never reaches the user: `canShrinkWithoutContext` catches it.
const sharedUnmapperError = /* @__PURE__ */ new Error();

export function assertUnmappable(condition: unknown): asserts condition {
  if (!condition) {
    throw sharedUnmapperError;
  }
}
