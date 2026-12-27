// What ⌘K and ⌘B open, counted while it's on the page: KeyObserver takes each key only then, and
// leaves it to the page and the browser otherwise.

const TARGET_COUNTS = { command_palette: 0, sidebar: 0 };

/**
 * Counts one more on the page, until the function it returns is called.
 *
 * @param {keyof typeof TARGET_COUNTS} name
 * @returns {() => void}
 */
export function addShortcutTarget(name) {
  TARGET_COUNTS[name] += 1;

  return () => {
    TARGET_COUNTS[name] -= 1;
  };
}

/** @param {keyof typeof TARGET_COUNTS} name */
export function hasShortcutTarget(name) {
  return TARGET_COUNTS[name] > 0;
}
