/**
 * Whether a key is the input method's own, while it composes letters (Japanese, Chinese): Escape
 * drops them, Enter takes them, the arrows walk its list. Safari has let go of the letters by the
 * time it sends the key that ends them, and only that key's code, 229, says so.
 *
 * @param {{ isComposing?: boolean; keyCode?: number }} event
 */
export function isComposingKey(event) {
  return Boolean(event.isComposing) || event.keyCode === 229;
}
