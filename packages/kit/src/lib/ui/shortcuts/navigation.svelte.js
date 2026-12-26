import { goto } from "$app/navigation";
import { registerShortcut } from "./shortcuts.svelte.js";

/**
 * Register one navigation destination for both direct keyboard access and command-palette
 * discovery. Register each page once, where the app's navigation is defined: a SidebarItem only
 * shows the keys, so they work whether or not the sidebar is open.
 *
 * @param {{
 *   keys: string;
 *   href: string;
 *   description: string;
 *   keywords?: string;
 *   group?: string;
 *   enabled?: import("./shortcuts.svelte.js").ShortcutEnabled;
 * }} definition
 */
export function registerNavigationShortcut(definition) {
  const { href, ...shortcut } = definition;

  return registerShortcut({
    ...shortcut,
    href,
    action: () => goto(href)
  });
}
