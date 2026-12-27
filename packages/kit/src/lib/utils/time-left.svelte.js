import { untrack } from "svelte";
import { SvelteSet } from "svelte/reactivity";

/** @typedef {"pointer" | "focus" | "window" | "stack" | "undone"} TimeLeftHold */

/**
 * The time left to act on something: a toast's before it goes, an Undo's before it's too late. It
 * goes only while nothing holds it: a pointer resting on what `watch` is given, keyboard focus in
 * it, or the window in the back.
 *
 * @param {{ durationMs: number; onend: () => void }} options
 */
export function createTimeLeft({ durationMs, onend }) {
  /** @type {SvelteSet<TimeLeftHold>} */
  const holds = new SvelteSet();
  let remaining_ms = durationMs;
  let started_at = 0;
  // Only while it's on the page: gone, nothing starts it again.
  let is_watched = false;
  // Nor once it's up, for an app that keeps what it was for on the page a while longer.
  let has_ended = false;
  // How many times it has started whole, so what draws it starts again too.
  let start_count = $state(1);
  /** @type {ReturnType<typeof setTimeout> | undefined} Set only while the time goes. */
  let timeout;

  function run() {
    if (!is_watched || has_ended || timeout !== undefined || holds.size > 0) return;

    started_at = performance.now();
    timeout = setTimeout(() => {
      stop();
      has_ended = true;
      onend();
    }, remaining_ms);
  }

  function stop() {
    if (timeout === undefined) return;

    clearTimeout(timeout);
    timeout = undefined;
    remaining_ms = Math.max(0, remaining_ms - (performance.now() - started_at));
  }

  /** @param {TimeLeftHold} reason */
  function hold(reason) {
    stop();
    holds.add(reason);
  }

  /** @param {TimeLeftHold} reason */
  function release(reason) {
    if (holds.delete(reason)) run();
  }

  /** Gives it back whole after an undo that failed. A pointer or focus still on it holds it. */
  function restart() {
    stop();
    remaining_ms = durationMs;
    has_ended = false;
    start_count += 1;
    holds.delete("undone");
    run();
  }

  // A page in a frame has focus only once it's clicked into, so there being hidden is all that says
  // it's in the back. A blur also fires as focus goes into a frame of the page's own, still in front.
  function followWindow() {
    const is_in_back = window.parent === window ? !document.hasFocus() : document.hidden;

    if (is_in_back) hold("window");
    else release("window");
  }

  /**
   * Starts the time, held for what the person does with `node`. An attachment.
   *
   * @param {HTMLElement} node
   */
  function watch(node) {
    const holdPointer = () => hold("pointer");
    const releasePointer = () => release("pointer");

    // Only focus the keyboard moved: a click leaves its button focused long after the pointer has
    // gone, which would hold the time for good.
    function followFocus(/** @type {FocusEvent} */ { target }) {
      if (target instanceof Element && target.matches(":focus-visible")) hold("focus");
      else release("focus");
    }

    // Taking a focused button off the page fires focusout in the middle of that update, where state
    // can't change, so where focus went is read just after.
    function leaveFocus() {
      queueMicrotask(() => {
        if (is_watched && !node.contains(document.activeElement)) release("focus");
      });
    }

    is_watched = true;
    node.addEventListener("pointerenter", holdPointer);
    node.addEventListener("pointerleave", releasePointer);
    node.addEventListener("focusin", followFocus);
    node.addEventListener("focusout", leaveFocus);
    window.addEventListener("focus", followWindow);
    window.addEventListener("blur", followWindow);
    document.addEventListener("visibilitychange", followWindow);

    // An attachment runs again as state it read changes, and a hold changes the time's own.
    untrack(() => {
      followWindow();

      // Already there, a pointer never enters: it rests on the bin it just pressed. A touch leaves
      // its hover behind with no pointer in it.
      if (node.matches(":hover") && matchMedia("(hover: hover)").matches) hold("pointer");

      run();
    });

    return () => {
      is_watched = false;
      stop();
      node.removeEventListener("pointerenter", holdPointer);
      node.removeEventListener("pointerleave", releasePointer);
      node.removeEventListener("focusin", followFocus);
      node.removeEventListener("focusout", leaveFocus);
      window.removeEventListener("focus", followWindow);
      window.removeEventListener("blur", followWindow);
      document.removeEventListener("visibilitychange", followWindow);
    };
  }

  return {
    durationMs,
    hold,
    release,
    restart,
    watch,
    get is_waiting() {
      return holds.size > 0;
    },
    get start_count() {
      return start_count;
    }
  };
}

/** @typedef {ReturnType<typeof createTimeLeft>} TimeLeft */
