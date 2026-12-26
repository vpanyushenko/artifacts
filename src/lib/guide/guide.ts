import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** What every agent is told ahead of what it's asked. */
export const guide = readFileSync(join(import.meta.dirname, 'guide.md'), 'utf8').trim();
