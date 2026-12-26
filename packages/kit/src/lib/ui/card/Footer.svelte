<script lang="ts">
  import { onMount } from "svelte";
  import type { Snippet } from "svelte";
  import { merge } from "../../utils/css.js";
  import { getCardContext, initCardContext } from "./context.svelte.js";
  import type { CardContext } from "./context.svelte.js";

  type Props = {
    children?: Snippet;
    /**
     * Small matches a small CardHeader: py-1.5, 36px tall at full scale with small Buttons in it.
     * Default is `"medium"`
     */
    size?: "small" | "medium";
    class?: string;
  };

  let { children, size = "medium", class: classes = "" }: Props = $props();

  // const context = getCardContext() || initCardContext();
  // $context.has_footer = true;

  let ref: HTMLDivElement | undefined;

  let context = $state<CardContext>();

  onMount(() => {
    const wrapper = ref?.closest(".data-tg-card-wrapper");

    if (wrapper) {
      context = getCardContext(wrapper.id);
      context.has_footer = true;
    }
  });
</script>

<div
  bind:this={ref}
  data-tg-card-footer
  class={merge(
    "flex flex-row justify-end border-t-[0.5px] border-gray-400 bg-background-200 sm:rounded-b-lg",
    size === "small" ? "py-1.5" : "py-4",
    "pr-[var(--tg-padding-right,1rem)] pl-[var(--tg-padding-left,1rem)]",
    classes
  )}
>
  {@render children?.()}
</div>
