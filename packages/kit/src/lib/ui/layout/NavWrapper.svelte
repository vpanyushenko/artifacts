<script lang="ts">
  import { afterNavigate, beforeNavigate } from "$app/navigation";
  import { onMount, tick } from "svelte";
  import type { Snippet } from "svelte";
  import { app } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { getContext, resolvePanelOffsets } from "./context.svelte.js";
  import { isPanelMotionOn, PANEL_MOTION_TRANSITION } from "./motion.js";

  type Props = { children?: Snippet; class?: string };

  let { children, class: classes = "" }: Props = $props();

  let ref: HTMLDivElement;
  let y = $state(0);

  const context = getContext();
  context.has_nav_wrapper = true;

  let header_hidden_offset = $state(60);

  // The offset is where the page <Header> sits, so the "header hidden" gate flips at the right scroll
  // point. Recompute after every navigation: a new route renders a different header at a different
  // offset, and reusing the mount-time value would flip the gate too early/late on the new page.
  // offsetTop counts from the nearest positioned ancestor, so it is summed up to the document: a page
  // wrapped in a `relative` element (the App's team-switch overlay) would otherwise read ~0, opening
  // the gate at scroll 0 so the leaf never leaves the trail.
  async function measureOffset() {
    await tick();

    const header_root = document.getElementById("tailglow-header-root");

    if (!header_root) return;

    let header_top = 0;
    let node: HTMLElement | null = header_root;

    while (node) {
      header_top += node.offsetTop;
      node = node.offsetParent instanceof HTMLElement ? node.offsetParent : null;
    }

    header_hidden_offset = header_top - header_root.offsetHeight;
  }

  onMount(measureOffset);
  afterNavigate(measureOffset);

  // The breadcrumb leaf mirrors the current page's <Header> (via app.title, gated on app.isHeaderHidden).
  // Reset both on navigation so a page without a <Header> can't inherit the previous page's leaf, and
  // so the new page always starts with its header shown (gate closed).
  beforeNavigate(() => {
    app.title = "";
    app.isHeaderHidden = false;
  });

  // A panel with pushNav runs full height beside the nav instead of under it, so the nav gives up
  // that panel's width. Like the content offsets, this only applies at lg+.
  let offsets = $derived(resolvePanelOffsets(context, app));
  let left_offset = $derived(context.sidebar_pushes_nav ? offsets.left : "0px");
  let right_offset = $derived(context.right_sidebar_pushes_nav ? offsets.right : "0px");
  let offset_transition = $derived(
    isPanelMotionOn(context)
      ? `left ${PANEL_MOTION_TRANSITION}, right ${PANEL_MOTION_TRANSITION}`
      : "none"
  );

  $effect.pre(() => {
    if (y > header_hidden_offset) {
      app.isHeaderHidden = true;
    } else {
      app.isHeaderHidden = false;
    }
  });
</script>

<svelte:window bind:scrollY={y} />

<div
  bind:this={ref}
  data-tg-layout-nav
  style={`--tg-nav-offset-l: ${left_offset}; --tg-nav-offset-r: ${right_offset};`}
  style:transition={offset_transition}
  class={merge(
    "fixed inset-x-0 top-0 z-40 flex h-16 flex-row items-center border-b border-gray-400 bg-background-100 px-4 text-gray-1000 shadow-xs lg:right-[var(--tg-nav-offset-r)] lg:left-[var(--tg-nav-offset-l)] lg:shadow-none",
    classes
  )}
>
  {@render children?.()}
</div>
