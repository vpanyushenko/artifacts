<script lang="ts">
  import type { Snippet } from "svelte";
  import { merge } from "../../utils/css.js";
  import { getContext } from "./context.svelte.js";

  type Props = {
    id: string;
    class?: string;
    children?: Snippet;
  };

  let { id, class: classes = "", children = undefined }: Props = $props();

  const context = getContext();
  let is_active = $derived(context.activeId === id);
</script>

<!--
  Every step shares one grid cell, so Steps is as tall as its tallest step. An inactive step is
  transparent and inert rather than `visibility: hidden`: a child with a transition (Kit's Form has
  one) would stay hidden for a frame after the step shows, and could not take focus in that frame.
-->
<div
  class={merge(
    "flex min-w-0 flex-col outline-hidden [grid-area:1/1]",
    is_active ? "" : "opacity-0",
    classes
  )}
  data-step={id}
  tabindex="-1"
  inert={!is_active}
  aria-hidden={is_active ? undefined : "true"}
>
  {@render children?.()}
</div>
