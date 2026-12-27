// Which of the kit's components no page of the app has in it, and src/kit-unused.css doesn't name.
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build, createFilter } from 'vite';
const lib = resolve('packages/kit/src/lib'); const used = new Set<string>();
await build({ logLevel: 'error', plugins: [{ name: 'used', generateBundle(_, bundle) { for (const chunk of Object.values(bundle)) if (chunk.type === 'chunk') for (const [id, { renderedLength }] of Object.entries(chunk.modules)) if (renderedLength) used.add(id.split('?')[0] ?? id); } }] });
const named = [...readFileSync('src/kit-unused.css', 'utf8').matchAll(/^@source not "(.+)";$/gm)].map(([, path = '']) => resolve('src', path)); const isNamed = createFilter(named.flatMap((path) => [path, `${path}/**`]));
const all = readdirSync(lib, { recursive: true }).map(String).filter((one) => one.endsWith('.svelte')); console.log(`${all.length} components, ${all.filter((one) => used.has(join(lib, one))).length} used`);
for (const one of all.sort()) if (!used.has(join(lib, one)) && !isNamed(join(lib, one))) console.log(`not named: ${one}, ${readFileSync(join(lib, one)).length} bytes`);
process.exit(0);
