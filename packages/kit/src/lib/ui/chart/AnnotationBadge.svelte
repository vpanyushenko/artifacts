<script lang="ts">
  import { merge } from "#lib/utils/css.js";
  import type { Snippet } from "svelte";
  import type { ChartAnnotationItem } from "./chart.d.ts";

  type Props = {
    annotations: ChartAnnotationItem<any>[];
    onselect?: (annotations: ChartAnnotationItem<any>[]) => void;
    isOngoing?: boolean;
    class?: string;
    style?: string;
    children?: Snippet;
  };

  let {
    annotations,
    onselect,
    isOngoing = false,
    class: classes = "",
    style = "",
    children
  }: Props = $props();

  let description = $derived(
    annotations.length === 1 && annotations[0].label
      ? `annotation: ${annotations[0].label}`
      : `${annotations.length} ${annotations.length === 1 ? "annotation" : "annotations"}`
  );
</script>

{#if onselect}
  <button
    type="button"
    aria-label={`View ${description}`}
    class={merge(
      classes,
      // Kit's keyboard ring in place of the badge's own edge, never the browser's outline.
      "cursor-pointer focus-visible:ring-focus focus-visible:ring-primary focus-visible:outline-hidden active:scale-95"
    )}
    class:animate-pulse={isOngoing}
    {style}
    onmousedown={(event) => {
      event.preventDefault();
      event.stopPropagation();
    }}
    onclick={(event) => {
      event.preventDefault();
      event.stopPropagation();
      onselect(annotations);
    }}
  >
    {@render children?.()}
  </button>
{:else}
  <span
    role="img"
    aria-label={description}
    class={merge(classes, "pointer-events-none")}
    class:animate-pulse={isOngoing}
    {style}
  >
    {@render children?.()}
  </span>
{/if}
