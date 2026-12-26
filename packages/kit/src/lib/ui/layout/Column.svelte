<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import type { Snippet } from "svelte";
  import { app } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { getColumnGrid } from "./context.svelte.js";

  type Props = {
    width?: "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "10" | "11" | "12";
    /**
     * Render on all viewports (default), mobile only, or desktop only. "mobile"/"desktop" key off
     * `app.isMobile` (viewport < 1024). This is device visibility; column stacking on a narrow
     * container is a separate concern.
     */
    visibility?: "all" | "mobile" | "desktop";
    /**
     * When a sibling column is hidden, absorb the col-span it frees so the row stays full (default
     * true). Set false to keep this column's width and leave the gap.
     */
    stretch?: boolean;
    class?: string;
    children?: Snippet;
  };

  type PropsWithData = Props & Record<`data-${string}`, any>;

  let {
    width = "12",
    visibility = "all",
    stretch = true,
    class: classes = "",
    children,
    ...rest
  }: PropsWithData = $props();

  const SPANS: Record<string, string> = {
    "1": "md:col-span-1",
    "2": "md:col-span-2",
    "3": "md:col-span-3",
    "4": "md:col-span-4",
    "5": "md:col-span-5",
    "6": "md:col-span-6",
    "7": "md:col-span-7",
    "8": "md:col-span-8",
    "9": "md:col-span-9",
    "10": "md:col-span-10",
    "11": "md:col-span-11",
    "12": "md:col-span-12"
  };

  let visible = $derived(
    visibility === "all" ||
      (visibility === "desktop" && !app.isMobile) ||
      (visibility === "mobile" && app.isMobile)
  );

  const grid = getColumnGrid();
  const id = $props.id();

  $effect(() => {
    grid?.set(id, { width: Number(width), stretch, visible });
  });

  // Effective span after a hidden sibling donates its width; falls back to base width.
  let span = $derived(grid ? grid.span(id) || Number(width) : Number(width));

  let isNarrow = $state(false);
  let observer: ResizeObserver | undefined;

  onMount(() => {
    const wrapper = document.getElementById("js-tg-content-wrapper");

    if (wrapper) {
      observer = new ResizeObserver(([entry]) => {
        const content_width = entry.contentRect.width;

        isNarrow = content_width < 768;
      });

      observer.observe(wrapper);
    }
  });

  onDestroy(() => {
    grid?.remove(id);

    if (observer) observer.disconnect();
  });
</script>

{#if visible}
  <div
    class={merge(
      `col-span-full ${isNarrow ? "" : SPANS[String(span)]} space-y-8 h-full gap-y-8 md:order-none`,
      classes
    )}
    {...rest}
  >
    {@render children?.()}
  </div>
{/if}
