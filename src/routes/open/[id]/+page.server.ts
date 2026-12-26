import { isSize, type Size } from '#lib/view/sizes.ts';
import { remembered } from '../../remembered.ts';
import type { PageServerLoad } from './$types';

/** The link says which version and size the app showed. After that it's this browser's own. */
export const load: PageServerLoad = ({ cookies, params, url }) => {
	const size = url.searchParams.get('size') ?? cookies.get(remembered.size);
	const version = Number(url.searchParams.get('version'));
	return {
		id: params.id,
		size: isSize(size) ? size : ('desktop' satisfies Size),
		version: Number.isSafeInteger(version) && version > 0 ? version : undefined,
	};
};
