import type { ICommand } from './ICommand.js';

/**
 * Interface that should be implemented in order to define
 * a synchronous command
 *
 * @since 1.5.0
 */
export interface Command<Model extends object, Real> extends ICommand<Model, Real, void> {}
