import { Live } from '#lib/live.svelte.ts';
import { say } from '#lib/view/say.ts';
import type { PhonesNow } from '../../server/phones.ts';

/** Whether phones on the Wi-Fi are let in, for as long as the component that makes it shows. */
export class Phones {
	now = $state.raw<PhonesNow>({ is: 'none' });

	constructor() {
		$effect(() => {
			const live = new Live('/phones', {
				message: (data) => {
					const was = this.now.is;
					const now: PhonesNow = JSON.parse(data);
					this.now = now;
					if (was === 'on' && now.is === 'off' && now.why === 'moved') {
						say('This Mac is on another network now, so its phones were cut off.');
					}
				},
			});
			return () => live.close();
		});
	}

	/** Lets them in, or cuts them all off. Whether that was done. */
	async turn(on: boolean) {
		const answer = await fetch('/phones', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ on }),
			signal: AbortSignal.timeout(10_000),
		}).catch(() => undefined);
		return Boolean(answer?.ok);
	}
}
