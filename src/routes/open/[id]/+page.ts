import type { PageLoad } from './$types';

/**
 * The address says which prototype and version show. The browser reads it by itself, so Back and
 * Forward work while the app is closed too.
 */
export const load: PageLoad = ({ data, params, url }) => {
	const version = Number(url.searchParams.get('version'));
	return {
		...data,
		id: params.id,
		version: Number.isSafeInteger(version) && version > 0 ? version : undefined,
	};
};
