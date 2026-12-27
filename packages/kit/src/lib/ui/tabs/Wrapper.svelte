<script lang="ts">
  import { navigating } from "$app/state";
  import { onDestroy, onMount, untrack } from "svelte";
  import type { Snippet } from "svelte";
  import { on } from "svelte/events";
  import { MediaQuery } from "svelte/reactivity";
  import { app } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { initContext } from "./context.svelte.js";

  type Props = {
    activeId: string;
    isLoading?: boolean;
    activeLabel?: string;
    class?: string;
    size?: "small" | "medium" | "large";
    theme?: "segments" | "tabs";
    /**
     * Dims the tabs as a disabled Button is dimmed; they stay in the Tab order, announced as
     * unavailable, and no click or key moves the selection. Give the reason with Kit's Tooltip
     * around the wrapper.
     */
    isDisabled?: boolean;
    /** What a screen reader calls the whole switch: what it picks, where no heading is tied to it. */
    ariaLabel?: string;
    children: Snippet;
  };

  let {
    activeId = $bindable(""),
    class: classes = "",
    isLoading = $bindable(false),
    size = "medium",
    theme = "segments",
    isDisabled = false,
    ariaLabel = undefined,
    children
  }: Props = $props();

  let containerElement: HTMLDivElement | undefined;
  const initial_theme = untrack(() => theme);
  const initial_size = untrack(() => size);

  const context = initContext({
    active_tab_id: activeId || containerElement?.querySelector("button")?.id || "",
    loading: isLoading,
    theme: initial_theme,
    size: initial_size,
    is_disabled: untrack(() => isDisabled)
  });

  $effect(() => {
    context.is_disabled = isDisabled;
  });

  context.find_tab = (id) =>
    containerElement?.querySelector<HTMLElement>(`[role="tab"][id="${CSS.escape(id)}"]`) ?? null;

  const KEY_STEPS: Record<string, "previous" | "next" | "first" | "last"> = {
    ArrowLeft: "previous",
    ArrowRight: "next",
    Home: "first",
    End: "last"
  };

  // A tablist is one stop in the Tab order: the arrows, Home and End move to a tab and select it,
  // through its own click so the tab's onclick runs as it does for the pointer.
  function onkeydown(event: KeyboardEvent) {
    hideReason();

    const step = KEY_STEPS[event.key];
    // Only a plain key moves: ⌃→ and the like belong to the page or the system, and a key another
    // control already used is its own.
    const has_modifier = event.ctrlKey || event.altKey || event.metaKey || event.shiftKey;

    if (!step || !containerElement || has_modifier || event.defaultPrevented) return;

    const tabs = Array.from(containerElement.querySelectorAll<HTMLElement>('[role="tab"]'));
    const current = tabs.findIndex((tab) => tab === document.activeElement);

    if (current < 0) return;

    event.preventDefault();

    if (context.is_disabled) return;

    // The options the key could move to, in the order it tries them: an arrow from the nearest on,
    // Home and End from the far one back. The arrows stop at the ends rather than wrapping: a tab bar
    // reads as a row, not a loop.
    const is_forward = step === "next" || step === "last";
    const candidates = is_forward ? tabs.slice(current + 1) : tabs.slice(0, current).reverse();

    if (step === "first" || step === "last") candidates.reverse();

    const next = candidates.find(isOn);

    next?.focus();
    next?.click();

    // The keys never rest on an option that's off, so the first one passed says why, over itself,
    // until the next key or until focus leaves.
    if (candidates[0] && !isOn(candidates[0])) context.explained_tab_id = candidates[0].id;
  }

  function isOn(tab: HTMLElement) {
    return tab.getAttribute("aria-disabled") !== "true";
  }

  const TAPPED_REASON_MS = 4000;
  let stop_waiting: (() => void) | undefined;

  function hideReason() {
    stop_waiting?.();
    stop_waiting = undefined;
    context.explained_tab_id = "";
  }

  onDestroy(() => stop_waiting?.());

  // A finger never hovers, so its tap on an option that's off says why, until the next tap anywhere, a
  // scroll or a few seconds.
  function explainTapped(event: PointerEvent) {
    if (event.pointerType !== "touch" || !(event.target instanceof Element)) return;

    const tab = event.target.closest<HTMLElement>('[role="tab"]');

    if (!tab || isOn(tab)) return;

    hideReason();
    context.explained_tab_id = tab.id;

    const timer = setTimeout(hideReason, TAPPED_REASON_MS);
    const removers = [
      on(window, "pointerdown", hideReason, { capture: true }),
      on(window, "scroll", hideReason, { capture: true, passive: true })
    ];

    stop_waiting = () => {
      clearTimeout(timer);

      for (const remove of removers) remove();
    };
  }

  onMount(() => {
    if (!activeId) {
      const tabs = Array.from(
        containerElement?.querySelectorAll<HTMLElement>('[role="tab"]') ?? []
      );

      context.active_tab_id = (tabs.find(isOn) ?? tabs[0])?.id ?? "";
    }
  });

  // Follow a controlled/external activeId change (a parent binding the value, restoring it from
  // storage, or another control setting the same bound value). Without this the tab is seeded once
  // at init and never tracks the prop, so the highlighted tab drifts from the applied value. Guarded
  // on a non-empty id so uncontrolled usage still falls back to the first tab via onMount. Writing
  // the same value doesn't re-trigger, so this and the reflect-back effect below converge, and each
  // only fires when its own dependency (the prop vs. the context) actually changes.
  $effect(() => {
    if (activeId) context.active_tab_id = activeId;
  });

  $effect(() => {
    activeId = context.active_tab_id;
  });

  $effect(() => {
    if (isLoading) {
      context.loading = true;
    } else if (!navigating || !isLoading) {
      context.loading = false;
    }
  });

  // Keep the active tab reachable when the strip is wider than its container. Only the strip's own
  // scrollLeft is touched -- scrollIntoView would also scroll every ancestor, jumping the page on
  // mount when the active tab is the last one.
  function scrollActiveIntoView(active_tab_id: string) {
    if (!containerElement) return;

    const active_button = context.find_tab(active_tab_id);

    if (!active_button) return;

    const left = active_button.offsetLeft;
    const right = left + active_button.offsetWidth;
    const view_left = containerElement.scrollLeft;
    const view_right = view_left + containerElement.clientWidth;

    if (left < view_left) {
      containerElement.scrollTo({ left, behavior: "smooth" });
    } else if (right > view_right) {
      containerElement.scrollTo({
        left: right - containerElement.clientWidth,
        behavior: "smooth"
      });
    }
  }

  $effect(() => {
    const active_tab_id = context.active_tab_id;

    if (!active_tab_id) return;

    // Read in the frame the browser lays out anyway: read as the bar mounts, the boxes force a layout
    // of the page drawn so far, and what the page adds after it (a crumb Svelte appends once the
    // effects that wrote it have run) costs a second one.
    const frame = requestAnimationFrame(() => scrollActiveIntoView(active_tab_id));

    return () => cancelAnimationFrame(frame);
  });

  // Under a finger a tab takes a press past the bar's edges (touch.css), which a bar that scrolls would
  // clip, so a bar with room for all its tabs says so.
  const touch_query = new MediaQuery("(pointer: coarse)", false);
  let has_room = $state(false);

  $effect(() => {
    if (!touch_query.current || !containerElement) return;

    const bar = containerElement;

    const observer = new ResizeObserver(() => {
      has_room = bar.scrollWidth <= bar.clientWidth;
    });

    // A tab added later widens what the bar holds without resizing the bar.
    const added = new MutationObserver(observeTabs);

    function observeTabs() {
      for (const tab of bar.children) observer.observe(tab);
    }

    observer.observe(bar);
    observeTabs();
    added.observe(bar, { childList: true });

    return () => {
      observer.disconnect();
      added.disconnect();
    };
  });

  // Segmented controls only. The underline `tabs` theme is a scrolling strip of natural-width tabs,
  // so stretching it would defeat the overflow behaviour it depends on.
  let is_full_width_segments = $derived(context.theme !== "tabs" && app.width === "sm");

  const THEMES_STYLES = {
    // `tabs` children are flex-none, so a strip too wide for its container scrolls instead of
    // clipping its leading and trailing tabs off both edges. `segments` children are flex-1 and
    // shrink to fit, so they never overflow and the scroll box is inert for that theme.
    //
    // Both themes keep the SIZE_STYLES height. `tabs` buttons carry no vertical margin so they fill
    // that height exactly rather than overhanging it, which is what lets this element scroll without
    // clipping them. Consumers depend on the height being the token: the Email Studio asserts its
    // viewport tabs match the app's Team Settings header at 36px.
    // Focus from the keys shows on the bar, since a tab draws none: a ring around a segmented one, and
    // the selected tab's own line lit and a pixel thicker on an underlined one. That line lies over
    // its tab, so it grows up into the room there and moves nothing.
    segments:
      "bg-segment-track rounded-md w-full p-1 shadow-xs ring-1 ring-inset ring-gray-400 has-focus-visible:ring-focus has-focus-visible:ring-primary",
    // The strip is only its line, which a rounded corner would curl up at the end.
    tabs: "rounded-none bg-transparent w-full border-b-[1px] border-gray-400 [--tg-tab-line-color:hsla(var(--gray-1000-hsla)/1)] [--tg-tab-line-width:2px] has-focus-visible:[--tg-tab-line-color:hsla(var(--primary-hsla)/1)] has-focus-visible:[--tg-tab-line-width:3px]"
  };

  const SIZE_STYLES = {
    small: "rounded-xs h-6",
    medium: "rounded-xs h-9",
    large: "rounded-md h-12"
  };

  // Small underline tabs are compact, not short: a 36px bar like a medium one, so their labels sit
  // level with small controls centered beside them, and the tabs themselves are narrower.
  let size_class = $derived(
    context.theme === "tabs" && context.size === "small"
      ? SIZE_STYLES.medium
      : SIZE_STYLES[context.size || "large"]
  );

  let touch_class = $derived.by(() => {
    if (context.theme !== "tabs") return "tg-touch-segments";

    // A large bar is past 44px as it is.
    return context.size === "large" ? "" : "tg-touch-underline";
  });
</script>

<div
  class={merge(
    size_class,
    touch_class,
    THEMES_STYLES[context.theme || "segments"],
    context.theme !== "tabs" && context.size === "large" ? "rounded-lg" : "",
    // Focus belongs to the tabs; the list takes it only from a click between them.
    "no-scrollbar relative flex items-end overflow-x-auto overflow-y-hidden text-gray-900 outline-hidden",
    isDisabled ? "cursor-not-allowed opacity-50" : "",
    classes,
    // After `classes` on purpose. A segmented control that hugs its content on desktop does so via
    // a consumer `w-fit`, and consumer classes merge last, so the phone rule has to come after them
    // to win. Below 640px a segmented control spans its container: at that width a content-hugging
    // track leaves a stranded gap and cramps its own labels.
    is_full_width_segments ? "w-full" : ""
  )}
  role="tablist"
  aria-label={ariaLabel}
  data-has-room={has_room ? "" : undefined}
  aria-orientation="horizontal"
  aria-disabled={isDisabled ? "true" : undefined}
  tabindex="-1"
  bind:this={containerElement}
  {onkeydown}
  onpointerup={explainTapped}
  onfocusout={hideReason}
>
  {@render children?.()}
</div>
