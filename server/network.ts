// Where phones on the same Wi-Fi find this Mac.
import { execFile } from 'node:child_process';
import { networkInterfaces } from 'node:os';

/** Its Wi-Fi and cables, by their names. A VPN's and a virtual machine's lead no phone here. */
const real = /^(en|eth|wl)/;

/** This Mac's addresses now, each with the name of what it's on. */
export const addresses = () =>
	Object.entries(networkInterfaces()).flatMap(([on, all = []]) =>
		all
			.filter(({ family, internal, address }) => {
				// One that starts so was given by nobody: there's no network there.
				const isGiven = !address.startsWith('169.254.');
				return real.test(on) && family === 'IPv4' && !internal && isGiven;
			})
			.map(({ address }) => ({ on, address })),
	);

/** What macOS calls its Wi-Fi, as `en0`. Nothing elsewhere. */
const wifi = () =>
	new Promise<string | undefined>((found) => {
		if (process.platform !== 'darwin') return found(undefined);
		execFile('networksetup', ['-listallhardwareports'], { timeout: 2000 }, (_, said) =>
			found(said?.match(/Hardware Port: Wi-Fi\s+Device: (\S+)/)?.[1]),
		);
	});

/** Its address on the Wi-Fi, or else on a cable, which mostly leads to the same router. */
export async function addressNow(): Promise<string | undefined> {
	const name = await wifi();
	const all = addresses();
	return (all.find(({ on }) => on === name) ?? all[0])?.address;
}
