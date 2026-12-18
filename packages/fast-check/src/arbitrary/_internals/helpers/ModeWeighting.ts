/**
 * The weights of the modes of an arbitrary depend on the way mode selectors are produced over the runs of a property:
 * - `iid`: selectors of distinct runs are independent from each others, see {@link nextModeSelector} as of today.
 *   Showing a mode owning a share `q` of the biased values at least once within the 100 runs executed by default
 *   happens with probability close to `1 - exp(-34.75 * q)`: only a few modes can be made (almost) certain,
 * - `stratified`: selectors are stratified across the runs of a block of 100 runs.
 *   Any mode owning a share of roughly 3% of the biased values shows up in (almost) every block:
 *   weights can be spread over many more modes.
 */
export type ModeWeighting = 'iid' | 'stratified';

/**
 * The weighting currently applied.
 * It has to be switched to `stratified` whenever {@link nextModeSelector} starts to produce stratified selectors.
 */
export const modeWeighting: ModeWeighting = 'iid';
