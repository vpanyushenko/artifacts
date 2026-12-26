import { isAgent } from '#lib/agents/names.ts';
import { isLetter } from '#lib/core/letters.ts';
import { isSize, type Size } from '#lib/view/sizes.ts';
import type { PageServerLoad } from './$types';
import { remembered } from './remembered.ts';

export const load: PageServerLoad = ({ cookies }) => {
	const share = Number(cookies.get(remembered.share));
	const size = cookies.get(remembered.size);
	const agent = cookies.get(remembered.agent);
	const version = cookies.get(remembered.version);
	return {
		share: share > 0 && share < 100 ? share : 40,
		size: isSize(size) ? size : ('phone' satisfies Size),
		open: cookies.get(remembered.open),
		/** The version of it that was open. */
		version: isLetter(version) ? version : undefined,
		agent: isAgent(agent) ? agent : undefined,
	};
};
