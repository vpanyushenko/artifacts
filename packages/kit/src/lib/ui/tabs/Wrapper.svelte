<script lang="ts">
  import { navigating } from "$app/state";
  import { onMount, untrack } from "svelte";
  import type { Snippet } from "svelte";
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
    children: Snippet;
  };

  let {
    activeId = $bindable(""),
    class: classes = "",
    isLoading = $bindable(false),
    size = "medium",
    theme = "segments",
    isDisabled = false,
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

    // The arrows stop at the ends rather than wrapping: a tab bar reads as a row, not a loop.
    let next = current;

    if (step === "previous") next = Math.max(current - 1, 0);
    else if (step === "next") next = Math.min(current + 1, tabs.length - 1);
    else if (step === "first") next = 0;
    else next = tabs.length - 1;

    if (next === current) return;

    tabs[next].focus();
    tabs[next].click();
  }

  onMount(() => {
    if (!activeId) {
      context.active_tab_id = containerElement?.querySelector("button")?.id || "";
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
    segments: "bg-segment-track rounded-md w-full p-1 shadow-xs ring-1 ring-inset ring-gray-400",
    tabs: "bg-transparent w-full border-b-[1px] border-gray-400"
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
</script>

<div
  class={merge(
    size_class,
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
  aria-orientation="horizontal"
  aria-disabled={isDisabled ? "true" : undefined}
  tabindex="-1"
  bind:this={containerElement}
  {onkeydown}
>
  {@render children?.()}
</div>
