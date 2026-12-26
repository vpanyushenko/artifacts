import { stepName } from '../core/step.ts';

/** What's open of a prototype: a version, at its newest step unless it names another. */
export type Opened = { version: string; step?: number };

/** What that's called, as far as it has to be told: `B` among several, `v1` when it's an older step. */
export const nameOf = ({ version, step }: Opened, several: boolean) =>
	[several && version, step && stepName(step)].filter(Boolean).join(' ');
