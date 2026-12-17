const sharedUnmapperError = /* @__PURE__ */ new Error();

export function assertUnmappable(condition: unknown): asserts condition {
  if (!condition) {
    throw sharedUnmapperError;
  }
}
