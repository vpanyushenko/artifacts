import { on } from "svelte/events";
import { isComposingKey } from "../../utils/composing.js";
import { isFocusMovingKeyDown, watchFocusMovingKeys } from "./focus-keys.js";
import { createShortcutHintWarmth } from "./hint-warmth.js";

// One warmth for the page, so moving from a sidebar item to a button keeps hints warm.
const warmth = createShortcutHintWarmth();

/** The page's one warmth, for a tooltip Kit times by hand, as a rich textarea's chips have. */
export function getShortcutHintWarmth() {
  return warmth;
}

/**
 * One control's shortcut hint, timed by the page's hint warmth (`createShortcutHintWarmth`).
 * `attach` listens on the control (the element the pointer rests on); `is_visible` says when the
 * hint shows. Focus moved by a key (Tab, an arrow) shows it at once, and a press hides it until the
 * pointer leaves, so it never sits over what was just clicked. Escape closes it.
 *
 * `canShow`, asked as the hint would show, keeps a hint with nothing to say hidden (a label shown
 * whole needs no tooltip naming it): one that never shows neither warms the page nor keeps it
 * warm.
 *
 * `reveal` shows the hint now when what it says arrives while it is wanted: the pointer has waited
 * out its wait on the control (− back at its least under the keys), or, given `is_key_focused`,
 * focus a key moved rests there (a step button reaching its bound under Enter). It does nothing
 * otherwise, nor after a press or Escape until the pointer leaves.
 *
 * `conceal` takes a hint whose text went away (− no longer at its least) off the screen, with the
 * pointer still on the control: the cool-down starts then, as if the pointer had left, since a hint
 * with nothing to say must not keep the page warm, whether it showed or Escape had closed it. It
 * stays wanted, so its text coming back shows it again.
 *
 * @param {{ canShow?: () => boolean }} [options]
 * @returns {{
 *   readonly is_visible: boolean;
 *   attach: (control: Element) => () => void;
 *   reveal: (is_key_focused?: boolean) => void;
 *   conceal: () => void;
 * }}
 */
export function createShortcutHint({ canShow } = {}) {
  let is_visible = $state(false);
  /** @type {((is_key_focused: boolean) => void) | undefined} */
  let reveal_on_control;
  /** @type {(() => void) | undefined} */
  let conceal_on_control;

  return {
    get is_visible() {
      return is_visible;
    },

    reveal(is_key_focused = false) {
      reveal_on_control?.(is_key_focused);
    },

    conceal() {
      conceal_on_control?.();
    },

    attach(control) {
      watchFocusMovingKeys();

      /** @type {ReturnType<typeof setTimeout> | undefined} */
      let warm_up_timer;
      let is_pressed = false;
      let is_pointer_over = false;
      // The pointer has waited out its wait here, or a key moved focus here, with no press, Escape
      // or leaving since: the hint shows whenever it has something to say. Apart from `is_visible`,
      // so a hint whose text goes and comes back under the resting pointer shows again.
      let is_wanted = false;
      /** @type {(() => void) | undefined} */
      let stop_closing_on_escape;

      function show() {
        clearTimeout(warm_up_timer);
        is_wanted = true;

        if (canShow && !canShow()) return;

        warmth.markShown();
        is_visible = true;
        stop_closing_on_escape ??= on(window, "keydown", closeOnEscape, { capture: true });
      }

      function takeOffScreen() {
        is_visible = false;
        stop_closing_on_escape?.();
        stop_closing_on_escape = undefined;
      }

      function hide() {
        // A hint that goes with the pointer elsewhere (focus moving on, Escape) starts the cool-down,
        // as the pointer leaving does; shown from a key, it would otherwise leave the page warm.
        if (is_visible && !is_pointer_over) warmth.markLeft(performance.now());

        clearTimeout(warm_up_timer);
        is_wanted = false;
        takeOffScreen();
      }

      // Escape closes a showing hint without moving focus, and still reaches the menu or dialog
      // it would close. The hint stays closed until the pointer leaves or focus moves on.
      /** @param {KeyboardEvent} event */
      function closeOnEscape(event) {
        if (event.key === "Escape" && !isComposingKey(event)) hide();
      }

      const removers = [
        on(control, "pointerenter", (event) => {
          if (event instanceof PointerEvent && event.pointerType === "touch") return;

          is_pressed = false;
          is_pointer_over = true;

          const delay_ms = warmth.resolveDelayMs(performance.now());

          if (delay_ms === 0) return show();

          warm_up_timer = setTimeout(show, delay_ms);
        }),
        on(control, "pointerleave", () => {
          warmth.markLeft(performance.now());
          is_pressed = false;
          is_pointer_over = false;
          hide();
        }),
        on(control, "pointerdown", () => {
          is_pressed = true;
          hide();
        }),
        // Only focus a key moved here shows the hint at once. Chromium also calls focus a script
        // gives :focus-visible (a dialog focusing its first control, focus put back on an opener as
        // Escape closes a menu), and that shows nothing and leaves the warmth as it was.
        on(control, "focusin", () => {
          if (
            !is_pressed &&
            isFocusMovingKeyDown() &&
            control.matches(":focus-visible, :has(:focus-visible)")
          ) {
            show();
          }
        }),
        // Focus moving within the control, or away while the pointer rests on it (a menu taking focus
        // as the pointer arrives on an item), leaves the hint to the pointer: its warm-up runs on.
        on(control, "focusout", (event) => {
          const next = event instanceof FocusEvent ? event.relatedTarget : null;

          if (is_pointer_over || (next instanceof Node && control.contains(next))) return;

          hide();
        })
      ];

      // Only while it is wanted, or focus a key moved rests here, and never after a press, which
      // hides the hint until the pointer leaves.
      reveal_on_control = (is_key_focused) => {
        if (is_visible || is_pressed) return;

        if (
          is_wanted ||
          (is_key_focused && control.matches(":focus-visible, :has(:focus-visible)"))
        ) {
          show();
        }
      };

      // A wait still running goes on, so text back before it ends shows as it ends.
      conceal_on_control = () => {
        if (is_visible || is_pointer_over) warmth.markLeft(performance.now());

        takeOffScreen();
      };

      // A control taken away from under the pointer (a page change, a list drawn again) gets no
      // pointerleave, so going counts as the pointer leaving it.
      return () => {
        if (is_pointer_over) warmth.markLeft(performance.now());

        hide();
        reveal_on_control = undefined;
        conceal_on_control = undefined;
        for (const remove of removers) remove();
      };
    }
  };
}
