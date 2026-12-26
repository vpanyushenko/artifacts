// What keeps an agent from being asked, as far as this Mac can tell before it's asked, or once that's
// over: it has no internet, isn't signed in, or its limit isn't over yet.
import { lookup } from 'node:dns/promises';
import { networkInterfaces } from 'node:os';
import { agents } from './index.ts';
import type { AgentId, Problem } from './types.ts';

export const offline: Problem = { says: 'This Mac has no internet.' };

/** Whether it's on a network at all. An address that starts so was given by nobody. */
const hasNetwork = () =>
	Object.values(networkInterfaces()).some((all) =>
		all?.some(({ internal, address }) => !internal && !/^(169\.254\.|fe80:)/i.test(address)),
	);

/** Whether that address can be found. Nothing is sent there. */
const isFound = (host: string) =>
	Promise.race([
		lookup(host).then(
			() => true,
			() => false,
		),
		new Promise<boolean>((done) => setTimeout(() => done(false), 5000).unref()),
	]);

/**
 * That, or nothing when there's no such thing to see. `failed` is what the agent said went wrong. Only
 * then is it asked whether the internet can be reached: behind some companies' proxies it can be, and
 * that says it can't.
 */
export async function keeps(agent: AgentId, failed?: Problem): Promise<Problem | undefined> {
	if (failed?.until && failed.until > Date.now()) return failed;
	if (!hasNetwork()) return offline;
	const { host, problem } = agents[agent];
	if (failed && !failed.lasts && !failed.command && !(await isFound(host))) return offline;
	return problem();
}
