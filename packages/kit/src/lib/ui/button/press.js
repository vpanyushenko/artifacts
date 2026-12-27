// How Kit's buttons press and go off, shared by Button and RowButton.

export const BUTTON_FOCUS_RING =
  "focus-visible:ring-primary focus-visible:outline-hidden focus-visible:ring-focus";

// The handlers a press runs, which an unavailable button holds back. Focus, blur and hover still
// reach it, so its tooltip shows.
const PRESS_HANDLERS = [
  "onclick",
  "onauxclick",
  "ondblclick",
  "onmousedown",
  "onmouseup",
  "onpointerdown",
  "onpointerup",
  "ontouchstart",
  "ontouchend",
  "onkeydown",
  "onkeyup"
];

/** @param {boolean} is_unavailable */
export function readPressClass(is_unavailable) {
  return is_unavailable ? "tg-hoverable cursor-not-allowed opacity-50" : "tg-pressable";
}

/**
 * An unavailable button's own props, without the handlers a press runs. It stays focusable
 * (aria-disabled, never the native disabled), so a keyboard reaches it and its tooltip says why;
 * held back instead, a hold to confirm cannot start and a key cannot run it.
 *
 * @param {Record<string, any>} props
 * @returns {Record<string, any>}
 */
export function holdPresses(props) {
  // A spread, since an attachment's key is a symbol, which Object.entries leaves out.
  const held = { ...props };

  for (const name of PRESS_HANDLERS) delete held[name];

  const consumer_onkeydown = props.onkeydown;

  // Its context menu still opens from the keyboard, as a right-click opens it: Shift-F10 and the
  // Menu key reach its onkeydown while Enter and Space stay held.
  if (typeof consumer_onkeydown === "function") {
    held.onkeydown = (/** @type {KeyboardEvent} */ event) => {
      if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
        consumer_onkeydown(event);
      }
    };
  }

  return held;
}

/**
 * The click and middle-click of a button or link: its own handlers, or nothing at all while it's
 * unavailable.
 *
 * @param {{ isUnavailable: () => boolean; readProps: () => Record<string, any> }} options
 */
export function createPressHandlers({ isUnavailable, readProps }) {
  return {
    /**
     * No handler, no link followed, no form submitted (a form's Enter clicks its submit button, and
     * that click is cancelled here too).
     *
     * @param {MouseEvent} event
     */
    onclick(event) {
      if (isUnavailable()) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }

      readProps().onclick?.(event);
    },

    /**
     * A middle click opens a link in a new tab without a click event.
     *
     * @param {MouseEvent} event
     */
    onauxclick(event) {
      if (isUnavailable()) {
        event.preventDefault();
        return;
      }

      readProps().onauxclick?.(event);
    }
  };
}
