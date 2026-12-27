/** @param {Element} element @returns {element is HTMLElement} */
function isDrawnMessage(element) {
  return (
    element instanceof HTMLElement &&
    element.offsetHeight > 1 &&
    !element.hasAttribute("data-chat-jump-room")
  );
}

/**
 * The last thing drawn in the thread, looked for inside a wrapper the app puts around every message.
 *
 * @param {HTMLElement} content
 */
function findNewest(content) {
  let newest = content;

  for (;;) {
    const parts = Array.from(newest.children).filter(isDrawnMessage);
    const last = parts[parts.length - 1];

    if (!last) return newest;

    newest = last;

    if (parts.length > 1) return newest;
  }
}

/**
 * Notes a thread's newest message, for asking later whether it has grown or anything has come in
 * under it. What comes in above it never counts. A message drawn anew since (its id changing as it's
 * saved) is judged by the whole thread's height.
 *
 * @param {HTMLElement} content The thread's messages, and the room under them.
 */
export function noteNewest(content) {
  const newest = findNewest(content);
  const newest_height = newest.offsetHeight;
  const content_height = content.offsetHeight;

  return {
    hasGrown() {
      if (!newest.isConnected) return content.offsetHeight > content_height;
      if (newest.offsetHeight > newest_height) return true;

      for (
        let node = /** @type {Element | null} */ (newest);
        node && node !== content;
        node = node.parentElement
      ) {
        for (let next = node.nextElementSibling; next; next = next.nextElementSibling) {
          if (isDrawnMessage(next)) return true;
        }
      }

      return false;
    }
  };
}
