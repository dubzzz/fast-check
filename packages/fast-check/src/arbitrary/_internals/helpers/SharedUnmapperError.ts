/**
 * Error thrown by built-in unmappers whenever they receive a value they cannot unmap.
 *
 * Unmappers are mostly called through `canShrinkWithoutContext`, which catches the error and answers `false`, so the
 * error never reaches the user. But some paths reject a lot of values: for instance, building a `string` on top of a
 * custom unit checks many strings against the unit. Building a new `Error` for each rejection would capture a stack
 * trace each time, which is costly, so all built-in unmappers throw this single instance instead.
 *
 * @internal
 */
export const sharedUnmapperError: Error = new Error('Value cannot be unmapped by this arbitrary');
