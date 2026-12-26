/** @typedef {HTMLFieldSetElement | HTMLInputElement | HTMLSelectElement} ResetControl */

/** @param {unknown} value @returns {unknown} */
function snapshotValue(value) {
  if (Array.isArray(value)) return value.map(snapshotValue);
  if (value instanceof Date) return new Date(value.getTime());

  return value;
}

/** @param {unknown} previous @param {unknown} current @returns {boolean} */
function valuesEqual(previous, current) {
  if (Array.isArray(previous) && Array.isArray(current)) {
    return (
      previous.length === current.length &&
      previous.every((value, index) => valuesEqual(value, current[index]))
    );
  }

  if (previous instanceof Date && current instanceof Date)
    return Object.is(previous.getTime(), current.getTime());

  return Object.is(previous, current);
}

/**
 * @param {ResetControl} control @param {() => unknown} getState @param {() => void} reset @param
 *   {() => void} sync
 */
export function attachFormReset(control, getState, reset, sync) {
  let attached = true;
  const pending_cleanups = new Set();
  /** @type {Set<ReturnType<typeof setTimeout>>} */
  const pending_syncs = new Set();
  const event_target = control.ownerDocument.defaultView ?? control.ownerDocument;

  /** @param {Event} event */
  function handleResetCapture(event) {
    if (control.form !== event.target) return;

    const previous_state = snapshotValue(getState());
    let finished = false;
    /** @type {{ target: EventTarget; listener: EventListener; capture: boolean }[]} */
    const listeners = [];
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    let cleanup_timer;

    function cleanup() {
      for (const { target, listener, capture } of listeners) {
        target.removeEventListener("reset", listener, capture);
      }

      listeners.length = 0;

      if (cleanup_timer !== undefined) clearTimeout(cleanup_timer);

      pending_cleanups.delete(cleanup);
    }

    function finish() {
      if (finished) return;

      finished = true;
      cleanup();

      if (!attached || event.defaultPrevented) return;

      if (valuesEqual(previous_state, getState())) reset();

      queueMicrotask(() => {
        if (attached && !event.defaultPrevented) sync();
      });

      // Native reset-button dispatch can flush microtasks before the browser resets controls.
      const sync_timer = setTimeout(() => {
        pending_syncs.delete(sync_timer);

        if (attached && !event.defaultPrevented) sync();
      }, 0);

      pending_syncs.add(sync_timer);
    }

    /** @param {EventTarget} target @param {boolean} capture */
    function addCompletionListener(target, capture) {
      /** @type {EventListener} */
      const listener = (current_event) => {
        if (current_event !== event) return;
        if (
          (capture && event.cancelBubble) ||
          (!capture &&
            (target === event_target ||
              event.cancelBubble ||
              (!event.bubbles && target === event.target)))
        ) {
          finish();
        }
      };

      target.addEventListener("reset", listener, capture);
      listeners.push({ target, listener, capture });
    }

    for (const target of event.composedPath()) {
      if (target !== event_target) addCompletionListener(target, true);

      addCompletionListener(target, false);
    }

    pending_cleanups.add(cleanup);
    cleanup_timer = setTimeout(cleanup, 0);
  }

  event_target.addEventListener("reset", handleResetCapture, { capture: true });
  return () => {
    attached = false;
    event_target.removeEventListener("reset", handleResetCapture, { capture: true });
    for (const cleanup of pending_cleanups) cleanup();
    for (const timer of pending_syncs) clearTimeout(timer);
    pending_syncs.clear();
  };
}
