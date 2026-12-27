import { isViewSize, type ViewSize } from '#lib/view/sizes.ts';
import { remembered } from '../../remembered.ts';
import type { PageServerLoad } from './$types';

/** The size picked in this browser the last time. Nothing of the address is read here: see +page.ts. */
export const load: PageServerLoad = ({ cookies }) => {
	const size = cookies.get(remembered.size);
	return { size: isViewSize(size) ? size : ('fill' satisfies ViewSize) };
};
