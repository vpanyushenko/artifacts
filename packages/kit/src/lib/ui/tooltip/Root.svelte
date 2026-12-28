<script lang="ts">
  import { untrack } from "svelte";
  import type { Snippet } from "svelte";
  import { on } from "svelte/events";
  import { app } from "../../index.js";
  import { isComposingKey } from "../../utils/composing.js";
  import { merge } from "../../utils/css.js";
  import { isFocusMovingKeyDown, watchFocusMovingKeys } from "../shortcuts/focus-keys.js";
  import { createShortcutHint } from "../shortcuts/shortcut-hint.svelte.js";
  import { initContext } from "./context.svelte.js";

  const generated_id = $props.id();

  type Props = {
    id?: string;
    isShowing?: boolean;
    children: Snippet;
    class?: string;
    placement?: "top" | "bottom" | "left" | "right";
    fill?: boolean;
    showWhenTruncated?: boolean;
    warmUp?: boolean;
    /** The id of the text that describes the control inside, which it is tied to. */
    describedBy?: string;
    /**
     * Shows the tooltip whatever the pointer and focus do, for as long as it's true: a field's
     * error words opened by the save that focused it, or by a press on its icon.
     */
    isOpen?: boolean;
  };

  let {
    id = generated_id,
    isShowing = $bindable(false),
    children,
    class: classes = "",
    placement = "top",
    fill = false,
    showWhenTruncated = false,
    warmUp = false,
    describedBy = undefined,
    isOpen = false
  }: Props = $props();

  const initial_id = untrack(() => id);
  const initial_placement = untrack(() => placement);
  const context = initContext({
    is_showing: isShowing,
    placement: initial_placement,
    root_id: initial_id
  });

  $effect.pre(() => {
    isShowing = context.is_showing;
  });

  let root_el: HTMLDivElement | undefined = $state();

  const TOOLTIP_CONTROL_SELECTOR =
    "button, a[href], input, select, textarea, [tabindex]:not([tabindex='-1'])";
  // Of several, the one in the Tab order is the one that takes focus: a tablist's selected tab.
  const TAB_ORDER_CONTROL_SELECTOR = `:is(${TOOLTIP_CONTROL_SELECTOR}):not([tabindex='-1'])`;

  function contentTruncated() {
    const content = root_el?.lastElementChild;

    if (!content) return false;

    return content.scrollWidth - content.clientWidth > 1;
  }

  let hovered = false;
  let focused = false;
  let is_dismissed = false;
  // With warmUp the tooltip shows like a shortcut hint: after a wait on the first control, then at
  // once while the pointer moves between controls. One with nothing to show (no popover, as a
  // Tooltip with no text has, or a label shown whole under showWhenTruncated) never shows, so it
  // neither warms the page nor keeps it warm.
  const shortcut_hint = createShortcutHint({
    canShow: () => context.popover_count > 0 && (!showWhenTruncated || contentTruncated())
  });

  function syncVisible() {
    let active = (hovered && !app.isTouch) || focused;

    if (warmUp) active = shortcut_hint.is_visible;

    context.is_showing =
      (isOpen || (active && !is_dismissed)) && (!showWhenTruncated || contentTruncated());
  }

  // Opened and closed from outside; one never opened this way is left as it was.
  let was_open = false;

  $effect(() => {
    const open = isOpen;

    if (!open && !was_open) return;

    was_open = open;
    untrack(syncVisible);
  });

  // Escape closes a showing tooltip without moving focus, and still reaches the menu or dialog it
  // would close. It stays closed until neither the pointer nor focus is on it. A warm-up tooltip's
  // hint closes itself.
  $effect(() => {
    if (warmUp || !context.is_showing) return;

    return on(
      window,
      "keydown",
      (event) => {
        if (event.key !== "Escape" || isComposingKey(event)) return;

        is_dismissed = true;
        syncVisible();
      },
      { capture: true }
    );
  });

  // Ties the description to each control inside that Tab stops on (a stepper's −, its field and its
  // +, as the tooltip shows over each), else to the first control, beside any description each has
  // of its own, following them as they are added or replaced later. A control that rewrites its own
  // aria-describedby, such as a field showing an error, gets the tooltip's id back each time.
  function tieDescriptionToControls(root: HTMLElement, description_id: string) {
    let controls: Element[] = [];

    function readIds(element: Element) {
      return (element.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean);
    }

    function untieDescription(element: Element) {
      const ids = readIds(element).filter((id) => id !== description_id);

      if (ids.length) element.setAttribute("aria-describedby", ids.join(" "));
      else element.removeAttribute("aria-describedby");
    }

    const control_observer = new MutationObserver(tieDescription);

    function findControls() {
      const tab_stops = Array.from(root.querySelectorAll(TAB_ORDER_CONTROL_SELECTOR));

      if (tab_stops.length) return tab_stops;

      const first_control = root.querySelector(TOOLTIP_CONTROL_SELECTOR);

      return first_control ? [first_control] : [];
    }

    function tieDescription() {
      const next_controls = findControls();
      const changed =
        next_controls.length !== controls.length ||
        next_controls.some((control, index) => control !== controls[index]);

      if (changed) {
        control_observer.disconnect();

        for (const control of controls) {
          if (!next_controls.includes(control)) untieDescription(control);
        }

        controls = next_controls;

        for (const control of controls) {
          control_observer.observe(control, {
            attributes: true,
            attributeFilter: ["aria-describedby"]
          });
        }
      }

      for (const control of controls) {
        const ids = readIds(control);

        if (!ids.includes(description_id)) {
          control.setAttribute("aria-describedby", [...ids, description_id].join(" "));
        }
      }
    }

    tieDescription();

    const root_observer = new MutationObserver(tieDescription);

    // A tab's tabindex moves with the selection, and the description moves with it.
    root_observer.observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["tabindex"]
    });

    return () => {
      root_observer.disconnect();
      control_observer.disconnect();

      for (const control of controls) untieDescription(control);
    };
  }

  $effect(() => {
    if (root_el && describedBy) return tieDescriptionToControls(root_el, describedBy);
  });

  $effect(watchFocusMovingKeys);

  $effect(() => {
    if (!warmUp) return;

    void shortcut_hint.is_visible;
    untrack(syncVisible);
  });

  // Text that arrives while a key's focus rests here (+ reaching its most under Enter, a reason
  // set as a control goes off) shows at once, as it would had focus arrived after it, and so does
  // text arriving under a pointer that has waited out its wait (− back at its least). Text that
  // goes while it shows (− leaving its least) takes the hint with it, which starts the cool-down
  // though the pointer stays: a tooltip with nothing to say keeps no page warm.
  let had_popover = false;

  $effect(() => {
    const has_popover = context.popover_count > 0;
    const arrived = has_popover && !had_popover;
    const gone = had_popover && !has_popover;

    had_popover = has_popover;

    if (gone && warmUp) untrack(shortcut_hint.conceal);
    if (!arrived) return;

    if (warmUp) untrack(() => shortcut_hint.reveal(focused));
    else if (focused) untrack(syncVisible);
  });
</script>

<!-- Only a frame for the control inside, which is what a screen reader meets; the pointer and focus
     events here only show and hide the tooltip. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  bind:this={root_el}
  data-tg-tooltip-wrapper
  tabindex="-1"
  class={merge("cursor-[inherit]", fill ? "block w-full min-w-0" : "w-fit leading-[0]", classes)}
  class:group={true}
  class:relative={true}
  {id}
  {@attach warmUp ? shortcut_hint.attach : undefined}
  onmouseenter={() => {
    hovered = true;
    syncVisible();
  }}
  onfocusin={(event) => {
    // Only focus a key moved here shows the tooltip: pointer focus must not leave one visible until
    // blur, and focus a script gives (a dialog opening, Escape putting focus back on an opener)
    // shows none, though Chromium calls it :focus-visible.
    if (
      isFocusMovingKeyDown() &&
      event.target instanceof Element &&
      event.target.matches(":focus-visible")
    ) {
      focused = true;
      syncVisible();
    }
  }}
  onmouseleave={() => {
    hovered = false;

    if (!focused) is_dismissed = false;

    syncVisible();
  }}
  onfocusout={() => {
    focused = false;

    if (!hovered) is_dismissed = false;

    syncVisible();
  }}
>
  {@render children?.()}
</div>
