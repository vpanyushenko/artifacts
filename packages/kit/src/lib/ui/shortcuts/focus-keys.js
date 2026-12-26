/**
 * The keys that move focus, as Kit's keyboard-only focus counts them: Tab, and a caret key outside
 * a text field (inside one it moves the caret). KeyObserver shows focus rings once one has moved
 * focus, and a tooltip shows on focus only while one is down, so focus a script gives (a dialog
 * focusing its first control as it opens, focus put back on an opener as Escape closes a menu)
 * shows none.
 */

const CARET_KEYS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"]); // prettier-ignore
const TEXT_FIELD_SELECTOR =
  "textarea, [contenteditable], input:not([type=checkbox], [type=radio], [type=range], [type=color], [type=file], [type=button], [type=submit], [type=reset], [type=image])";

/** @type {Set<string>} */
const keys_down = new Set();

let is_listening = false;

/** @param {KeyboardEvent} event */
export function isFocusMovingKey(event) {
  if (event.key === "Tab") return true;

  const is_in_text_field =
    event.target instanceof Element && event.target.matches(TEXT_FIELD_SELECTOR);

  return CARET_KEYS.has(event.key) && !is_in_text_field;
}

/** @param {KeyboardEvent} event */
function onkeydown(event) {
  if (isFocusMovingKey(event)) keys_down.add(event.key);
}

/** @param {KeyboardEvent} event */
function onkeyup(event) {
  keys_down.delete(event.key);
}

// A key let go in another window never sends its keyup here.
function onblur() {
  keys_down.clear();
}

/** Starts following the keys that move focus, once for the page. */
export function watchFocusMovingKeys() {
  if (is_listening || typeof window === "undefined") return;

  is_listening = true;
  // Capturing, so a component that stops a key from bubbling still counts it.
  window.addEventListener("keydown", onkeydown, true);
  window.addEventListener("keyup", onkeyup, true);
  window.addEventListener("blur", onblur);
}

let focus_moved_by_key_depth = 0;

/**
 * Counts focus given while `run` runs as moved by a key: a menu opened with Enter or Space puts
 * focus on its first item for that key, so the item shows its tooltip as an arrow key's would (a
 * lone disabled item saying why).
 *
 * @param {() => void} run
 */
export function countFocusAsKeyMoved(run) {
  focus_moved_by_key_depth += 1;

  try {
    run();
  } finally {
    focus_moved_by_key_depth -= 1;
  }
}

/** Whether a key that moves focus is down: focus arriving now was moved by the keyboard. */
export function isFocusMovingKeyDown() {
  return keys_down.size > 0 || focus_moved_by_key_depth > 0;
}
