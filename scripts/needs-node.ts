// Vite, SvelteKit's tools and Playwright run on Node. On a machine with none, Bun quietly takes its
// place, and SvelteKit then crashes on TypeScript 7.1 without saying why. This says it first.
import { engines } from '../package.json';

const found = (): { node?: string; bun?: string } => {
	try {
		return JSON.parse(
			Bun.spawnSync(['node', '-p', 'JSON.stringify(process.versions)']).stdout.toString(),
		);
	} catch {
		return {};
	}
};

const { node, bun } = found();
if (!node || bun || !Bun.semver.satisfies(node, engines.node)) {
	console.error(
		`artifacts needs Node ${engines.node.replace('>=', '')} or later beside Bun: Vite, SvelteKit's tools and Playwright run on it.
Found ${node && !bun ? `Node ${node}` : 'no Node'}. Get it from https://nodejs.org, then run "bun install" again.`,
	);
	process.exit(1);
}
