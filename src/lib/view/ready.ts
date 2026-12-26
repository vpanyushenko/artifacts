import { stepName } from '../core/step.ts';
import type { At } from '../core/types.ts';

/**
 * What's said of a step as it's ready: `B is now v2`, `C is ready` for a new version, or `v2 is ready`
 * where there's only one. And which step it came from, `on`, unless that's the one before.
 */
export function ready({ version, step }: At, on: At | undefined, several: boolean): string {
	const isBefore = on?.version !== version || step === on.step + 1;
	const from = isBefore ? '' : `, from ${stepName(on.step)}`;
	if (!several) return `${stepName(step)} is ready${from}`;
	return step === 1 ? `${version} is ready` : `${version} is now ${stepName(step)}${from}`;
}
