import { isSize } from '#lib/view/sizes.ts';
import { remembered } from '../../remembered.ts';
import type { PageServerLoad } from './$types';

/** The size this browser had the last time, if there was one. Nothing of the address is read here: see +page.ts. */
export const load: PageServerLoad = ({ cookies }) => {
	const size = cookies.get(remembered.size);
	return { size: isSize(size) ? size : undefined };
};
