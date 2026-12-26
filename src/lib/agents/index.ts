import type { Agent } from './agent.ts';
import { claude } from './claude.ts';
import { codex } from './codex.ts';
import { names } from './names.ts';
import type { AgentId, AgentNow } from './types.ts';

export const agents: Record<AgentId, Agent> = { claude, codex };

let asking: Promise<AgentNow[]> | undefined;

/** Each agent, and why it can't be asked if it can't. Asked for twice at once, it's looked up once. */
export function agentsNow(): Promise<AgentNow[]> {
	asking ??= Promise.all(
		Object.values(agents).map(async ({ id, problem }) => ({
			id,
			name: names[id],
			problem: await problem(),
		})),
	).finally(() => {
		asking = undefined;
	});
	return asking;
}
