import type { AgentId } from './types.ts';

/** Every agent the chat can ask, in the menu's order. */
export const names: Record<AgentId, string> = { claude: 'Claude Code', codex: 'Codex' };

export const isAgent = (id: unknown): id is AgentId =>
	typeof id === 'string' && Object.hasOwn(names, id);
