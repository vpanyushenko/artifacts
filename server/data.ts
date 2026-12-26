import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

/** The folder that holds everything the app keeps: ARTIFACTS_DATA, or this person's own. */
export const dataFolder = (env = process.env) =>
	resolve(
		env.ARTIFACTS_DATA ||
			(process.platform === 'darwin'
				? join(homedir(), 'Library/Application Support/artifacts')
				: join(env.XDG_DATA_HOME || join(homedir(), '.local/share'), 'artifacts')),
	);
