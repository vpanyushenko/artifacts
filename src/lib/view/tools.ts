import { icons } from './icons.ts';

/** What a press on the prototype does, each with the key that picks it. */
export const tools = {
	use: { name: 'Use', hint: 'Use the prototype (V)', key: 'v', icon: icons.use },
	comment: {
		name: 'Comment',
		hint: 'Comment on a part or a box (C)',
		key: 'c',
		icon: icons.comment,
	},
	draw: { name: 'Draw', hint: 'Draw on it (D)', key: 'd', icon: icons.draw },
};

export type Tool = keyof typeof tools;

export const toolFor = (key: string): Tool | undefined =>
	(Object.keys(tools) as Tool[]).find((tool) => tools[tool].key === key.toLowerCase());
