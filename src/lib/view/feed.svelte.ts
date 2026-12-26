import type { Prototype } from '../core/types.ts';

/** Follows the live feed for as long as the component that makes it shows. */
export class Feed {
	/** Every prototype as it is now. Undefined until the feed's first word. */
	prototypes = $state.raw<Prototype[]>();

	constructor() {
		$effect(() => {
			const source = new EventSource('/feed');
			source.onmessage = ({ data }) => {
				this.prototypes = JSON.parse(data);
			};
			return () => source.close();
		});
	}
}
