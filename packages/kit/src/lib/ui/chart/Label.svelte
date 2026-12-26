<script lang="ts">
  import type { Snippet } from "svelte";
  import { merge } from "../../utils/css.js";

  type Props = {
    label?: string;
    /** Text, or markup of the app's own drawn in its place, one truncated line either way. */
    caption?: string | Snippet;
    class?: string;
  };

  let { label = "", caption = "", class: classes = "" }: Props = $props();
</script>

<!-- Every chart's title row, styled like InputLabel and InputCaption, so a card mixing chart kinds
     reads as one set of labels. The caption sits under the title rather than across from it, where
     it would run into the next chart's title in a row of tiles. Its line is one text line tall, so
     markup in it coming or going never moves what sits below. -->
<div class={merge("min-w-0", classes)}>
  {#if label}<p class="truncate text-sm leading-6 font-medium text-gray-1000">{label}</p>{/if}
  {#if caption}
    <p class="h-5 truncate text-sm leading-5 text-gray-900" data-chart-caption>
      {#if typeof caption === "string"}{caption}{:else}{@render caption()}{/if}
    </p>
  {/if}
</div>
