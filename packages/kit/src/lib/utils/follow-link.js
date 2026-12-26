import { goto } from "$app/navigation";

/**
 * Goes to `href` as a link would: within the app through SvelteKit's router, and anywhere else with
 * a full page load. SvelteKit 3's goto refuses a URL outside the app, where SvelteKit 2 loaded it.
 *
 * @param {{ href: string } & import("$app/navigation").GotoOptions} options The goto options are
 *   used only for a URL in the app.
 * @returns {Promise<void>}
 */
export async function followLink({ href, ...goto_options }) {
  const url = new URL(href, window.location.href);

  if (url.origin !== window.location.origin) {
    window.location.assign(url.href);

    return;
  }

  return goto(href, goto_options);
}
