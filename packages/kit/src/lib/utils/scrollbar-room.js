// How wide a floating scrollbar's thumb can grow, as on a Mac while the pointer is over it.
const FLOATING_THUMB_ROOM_PX = 12;

/**
 * Keeps room at the right of a scroll area, while its content overflows, for a scrollbar that
 * floats over the content, so the thumb never covers what ends at the right edge. A scrollbar that
 * takes room of its own needs none.
 *
 * @param {HTMLElement} node
 */
export function reserveFloatingThumbRoom(node) {
  function update() {
    const style = getComputedStyle(node);
    const borders = parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth);
    const is_floating = node.offsetWidth - node.clientWidth - borders < 1;
    const is_overflowing = node.scrollHeight > node.clientHeight + 1;
    const padding = is_overflowing && is_floating ? `${FLOATING_THUMB_ROOM_PX}px` : "";

    if (node.style.paddingRight !== padding) node.style.paddingRight = padding;
  }

  // The border box, so the padding this sets never reports a resize of its own.
  const resize_observer = new ResizeObserver(update);
  const mutation_observer = new MutationObserver(update);

  resize_observer.observe(node, { box: "border-box" });
  mutation_observer.observe(node, { childList: true, subtree: true });
  update();

  return () => {
    resize_observer.disconnect();
    mutation_observer.disconnect();
  };
}
