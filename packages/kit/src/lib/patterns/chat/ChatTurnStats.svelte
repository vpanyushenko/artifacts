<script lang="ts">
  import { Clock, Wrench } from "@lucide/svelte";
  import { merge } from "../../utils/css.js";

  type Props = {
    elapsedSeconds: number;
    /** Tool calls made so far. Left out, the row shows only the time; 0 still shows. */
    toolCount?: number;
    /** The time alone, with no icon, as a call's timer reads (1:05), for a narrow chat. */
    isShort?: boolean;
    class?: string;
  };

  let {
    elapsedSeconds,
    toolCount = undefined,
    isShort = false,
    class: classes = ""
  }: Props = $props();

  let total = $derived(Math.floor(Math.max(0, elapsedSeconds)));
  let minutes = $derived(Math.floor(total / 60));
  let seconds = $derived(total % 60);

  let short_time = $derived.by(() => {
    const hours = Math.floor(minutes / 60);
    const parts = hours > 0 ? [hours, minutes % 60, seconds] : [minutes, seconds];

    return parts.map((part, index) => (index ? String(part).padStart(2, "0") : part)).join(":");
  });
</script>

<!-- Fixed-width digits, so the row does not shift as the counters tick. -->
<span class={merge("inline-flex shrink-0 items-center gap-3 whitespace-nowrap", classes)}>
  <span class="inline-flex items-center gap-2 tabular-nums" data-elapsed-time>
    {#if !isShort}<Clock class="h-4 w-4" aria-hidden="true" />{/if}
    <span class="sr-only">Elapsed time:</span>
    {#if isShort}
      <!-- One piece of text, as a screen reader reads it, over the room its widest takes. -->
      <span class="inline-grid text-right">
        <span class="invisible col-start-1 row-start-1" aria-hidden="true">
          {minutes < 60 ? "00:00" : "0:00:00"}
        </span>
        <span class="col-start-1 row-start-1">{short_time}</span>
      </span>
    {:else}
      <span class="inline-flex items-baseline">
        {#if minutes > 0}
          <span class="inline-block min-w-[2ch] text-right">{minutes}</span><span>m&nbsp;</span>
        {/if}
        <span class="inline-block w-[2ch] text-right">{seconds}</span><span>s</span>
      </span>
    {/if}
  </span>
  {#if toolCount !== undefined}
    <span class="inline-flex items-center gap-2 tabular-nums" data-tool-count>
      <Wrench class="h-4 w-4" aria-hidden="true" />
      <span class="min-w-[2ch]">{toolCount}</span>
      <span class="sr-only">tool calls</span>
    </span>
  {/if}
</span>
