import { on } from "svelte/events";
import { isTextInputTarget } from "../shortcuts/shortcuts.svelte.js";

// Each comes ahead of what it changes. A key too: an editor can take one and write the line itself.
const TYPING_EVENTS = /** @type {const} */ (["keydown", "beforeinput", "paste", "cut", "drop"]);

/** @param {Event} event */
function findTextBox(event) {
  if (!(event.target instanceof Element) || !isTextInputTarget(event)) return null;

  return event.target.closest("input, textarea, [contenteditable]:not([contenteditable='false'])");
}

/** @param {Element} box */
function isEmpty(box) {
  if (box instanceof HTMLInputElement || box instanceof HTMLTextAreaElement) return !box.value;

  return !box.textContent;
}

/**
 * Follows what a person does to the text boxes in `surface`: typing in one, or dragging one taller
 * by its corner. `onbefore` runs ahead of what that changes, and `onemptyorgone` once typing has left
 * its box with nothing in it (sent, or cleared) or out of the page (an edit saved, or left with
 * Escape). One out of the page keeps its words, so being empty doesn't tell.
 *
 * `isAtWork` says whether they're at it now, until what they did is drawn. That takes two frames: a
 * box that fits itself to its text can wait for the first to measure it.
 *
 * @param {HTMLElement} surface
 * @param {{ onbefore: () => void; onemptyorgone: () => void }} handlers
 */
export function followTyping(surface, { onbefore, onemptyorgone }) {
  let frame = 0;
  let is_pressing = false;

  /** @param {() => void} [ondrawn] */
  function waitUntilDrawn(ondrawn) {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        frame = 0;
        ondrawn?.();
      });
    });
  }

  /** @param {Event} event */
  function ontype(event) {
    const box = findTextBox(event);

    if (!box) return;

    onbefore();
    waitUntilDrawn(() => {
      if (isEmpty(box) || !box.isConnected) onemptyorgone();
    });
  }

  /** @param {Event} event */
  function onpress(event) {
    if (!findTextBox(event)) return;

    onbefore();
    is_pressing = true;
  }

  function onrelease() {
    if (!is_pressing) return;

    is_pressing = false;
    waitUntilDrawn();
  }

  const stop_listening = [
    ...TYPING_EVENTS.map((type) => on(surface, type, ontype, { capture: true })),
    on(surface, "pointerdown", onpress, { capture: true }),
    // A finger that goes on to scroll the box ends its press with a cancel.
    on(window, "pointerup", onrelease, { capture: true }),
    on(window, "pointercancel", onrelease, { capture: true })
  ];

  return {
    isAtWork: () => is_pressing || frame !== 0,
    stop() {
      cancelAnimationFrame(frame);
      for (const stop of stop_listening) stop();
    }
  };
}
