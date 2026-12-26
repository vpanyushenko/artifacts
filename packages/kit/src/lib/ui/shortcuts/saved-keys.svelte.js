import { readShortcutKeys, subscribeToShortcuts } from "./shortcuts.svelte.js";

/**
 * The keys a shortcut answers now, for a component showing the shortcut it was given: a person may
 * have changed them from the default in ShortcutSettings.
 *
 * @param {() => string} getDefaultKeys
 */
export function createSavedShortcutKeys(getDefaultKeys) {
  let version = $state(0);
  let change_count = 0;

  // Write-only, as in CommandPalette: the listener can run inside another component's effect.
  $effect(() => {
    if (!getDefaultKeys()) return;

    return subscribeToShortcuts(() => {
      version = ++change_count;
    });
  });

  return {
    get keys() {
      version;

      const default_keys = getDefaultKeys();

      return default_keys ? readShortcutKeys(default_keys) : default_keys;
    }
  };
}
