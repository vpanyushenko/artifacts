// The code a phone scanned has a key at the end of its link. It's taken out before anything else runs
// here, so neither the router nor the address keeps it.
import { signing } from '#lib/signing.svelte.ts';

signing.take();
