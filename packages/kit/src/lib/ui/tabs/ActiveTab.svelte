<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import { prefersReducedMotion } from "svelte/motion";
  import { merge } from "../../utils/css.js";
  import { readMotionTiming } from "../../utils/motion.js";
  import { TAB_INDICATOR_STYLES } from "./config.js";
  import { getContext } from "./context.svelte.js";

  type Props = { class?: string };

  let { class: classes = "" }: Props = $props();

  const tabs_context = getContext();
  if (!tabs_context) throw new Error("TabsActive must be used within TabsWrapper");

  const context = tabs_context;

  // At rest the selected tab draws the mark itself, laid out with it, so a first paint measures
  // nothing. This draws the mark only as it glides from one tab to the next.
  context.has_indicator = true;
  context.indicator_class = untrack(() => classes);

  $effect(() => {
    context.indicator_class = classes;
  });

  onDestroy(() => {
    context.has_indicator = false;
    context.is_gliding = false;
  });

  type Box = { left: number; width: number };

  let glide: { from: Box; to: Box } | null = $state(null);
  let slider: HTMLDivElement | undefined = $state();

  function readBox(element: HTMLElement): Box {
    return { left: element.offsetLeft, width: element.offsetWidth };
  }

  // The tab it was drawn on first is no change, so mounting reads nothing; a change reads the two
  // tabs' boxes as it happens. A glide still under way starts the next from where it is.
  let placed_tab_id = untrack(() => context.active_tab_id);

  $effect(() => {
    const active_tab_id = context.active_tab_id;

    if (active_tab_id === placed_tab_id) return;

    const previous_tab_id = placed_tab_id;

    placed_tab_id = active_tab_id;

    const from_element = untrack(() => slider) ?? context.find_tab(previous_tab_id);
    const to_element = context.find_tab(active_tab_id);

    if (!from_element || !to_element || prefersReducedMotion.current) return;

    glide = { from: readBox(from_element), to: readBox(to_element) };
    context.is_gliding = true;
  });

  function glideToTab(element: HTMLDivElement) {
    if (!glide) return;

    const { from, to } = glide;
    const timing = readMotionTiming(element, { duration: "gentle" });
    const animation = element.animate(
      [
        { left: `${from.left}px`, width: `${from.width}px` },
        { left: `${to.left}px`, width: `${to.width}px` }
      ],
      { duration: timing.duration, easing: timing.css, fill: "forwards" }
    );

    animation.onfinish = () => {
      glide = null;
      context.is_gliding = false;
    };

    return () => animation.cancel();
  }
</script>

{#if glide}
  {#key glide}
    <div
      bind:this={slider}
      {@attach glideToTab}
      aria-hidden="true"
      class={merge(
        "pointer-events-none absolute",
        context.theme === "tabs" ? "top-0 bottom-0" : "top-1 bottom-1",
        context.size === "large" ? "rounded-md" : "rounded-sm",
        TAB_INDICATOR_STYLES[context.theme || "segments"],
        classes
      )}
    ></div>
  {/key}
{/if}
