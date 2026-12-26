<script lang="ts">
  import { merge } from "../../utils/css.js";
  import { getContext } from "./context.svelte.js";

  type Props = { class?: string };

  let { class: classes = "" }: Props = $props();

  const context = getContext();

  // "X-Y of N" or "X-Y of many" — falls back to "0 results" when the page is empty (e.g. a
  // filter that matched nothing, or a backward navigation past the start).
  let from = $derived(context.count > 0 ? context.offset + 1 : 0);
  let to = $derived(context.count > 0 ? context.offset + context.count : 0);
  let total_label = $derived(context.total === null ? "many" : context.total.toLocaleString());
</script>

<div class={merge("hidden sm:block", classes)}>
  <p class="text-sm whitespace-nowrap text-gray-900">
    {#if context.count === 0 && context.total === 0}
      <span class="font-medium text-gray-1000">0</span> results
    {:else if context.total !== null && context.count >= context.total}
      Showing <span class="font-medium text-gray-1000">{context.total}</span> total
    {:else}
      Showing
      <span class="font-medium text-gray-1000">{from.toLocaleString()}</span>
      -
      <span class="font-medium text-gray-1000">{to.toLocaleString()}</span>
      of
      <span class="font-medium text-gray-1000">{total_label}</span>
    {/if}
  </p>
</div>
