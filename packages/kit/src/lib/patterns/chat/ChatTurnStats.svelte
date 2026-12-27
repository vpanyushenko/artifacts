<script lang="ts">
  import { Clock, Wrench } from "@lucide/svelte";
  import { merge } from "../../utils/css.js";

  type Props = {
    elapsedSeconds: number;
    /** Tool calls made so far. Left out, the row shows only the time; 0 still shows. */
    toolCount?: number;
    class?: string;
  };

  let { elapsedSeconds, toolCount = undefined, class: classes = "" }: Props = $props();

  let minutes = $derived(Math.floor(Math.max(0, elapsedSeconds) / 60));
  let seconds = $derived(Math.floor(Math.max(0, elapsedSeconds)) % 60);
</script>

<!-- Fixed-width digits, so the row does not shift as the counters tick. -->
<span class={merge("inline-flex shrink-0 items-center gap-3 whitespace-nowrap", classes)}>
  <span class="inline-flex items-center gap-2 tabular-nums" data-elapsed-time>
    <Clock class="h-4 w-4" aria-hidden="true" />
    <span class="sr-only">Elapsed time:</span>
    <span class="inline-flex items-baseline">
      {#if minutes > 0}
        <span class="inline-block min-w-[2ch] text-right">{minutes}</span><span>m&nbsp;</span>
      {/if}
      <span class="inline-block w-[2ch] text-right">{seconds}</span><span>s</span>
    </span>
  </span>
  {#if toolCount !== undefined}
    <span class="inline-flex items-center gap-2 tabular-nums" data-tool-count>
      <Wrench class="h-4 w-4" aria-hidden="true" />
      <span class="min-w-[2ch]">{toolCount}</span>
      <span class="sr-only">tool calls</span>
    </span>
  {/if}
</span>
