import { isSize, type Size } from '#lib/view/sizes.ts';
import type { PageServerLoad } from './$types';
import { remembered } from './remembered.ts';

export const load: PageServerLoad = ({ cookies }) => {
	const share = Number(cookies.get(remembered.share));
	const size = cookies.get(remembered.size);
	return {
		share: share > 0 && share < 100 ? share : 40,
		size: isSize(size) ? size : ('phone' satisfies Size),
	};
};
