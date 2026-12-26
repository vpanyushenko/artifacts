<script lang="ts">
  import { Check, ChevronDown, CircleAlert } from "@lucide/svelte";
  import { Chip, RollingNumber, Spinner } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { motionFade, motionSlide } from "../../utils/motion.js";
  import ChatToolCall from "./ChatToolCall.svelte";
  import { countMarkedToolCalls, countToolCallsByMeta } from "./tool-call-runs.js";
  import type { ChatToolCallCount, ChatToolCallItem } from "./types.d.ts";

  type Props = {
    calls: ChatToolCallItem[];
    /** Keeps the chip running while more calls may join it, such as while its response runs. */
    isRunning?: boolean;
    /** Its response has ended, so no call in it still runs, even one never marked done. */
    isFinished?: boolean;
    open?: boolean;
    /** The ids of the calls whose details are open; bind it to keep them open across redraws. */
    openCallIds?: string[];
    /**
     * Replaces the finished summary, which counts the calls by their meta, each count rolling as it
     * changes. Counts of the app's own, worded its way, are drawn the same way, each rolling; a
     * string shows as its text.
     */
    summarize?: (calls: ChatToolCallItem[]) => string | ChatToolCallCount[];
    class?: string;
  };

  let {
    calls,
    isRunning = false,
    isFinished = false,
    open = $bindable(false),
    openCallIds = $bindable([]),
    summarize = undefined,
    class: classes = ""
  }: Props = $props();

  let is_running = $derived(
    !isFinished && (isRunning || calls.some((call) => call.status === "running"))
  );
  let current_label = $derived(
    ([...calls].reverse().find((call) => call.status === "running") ?? calls[calls.length - 1])
      ?.label ?? ""
  );
  let marked = $derived(countMarkedToolCalls(calls));
  let summary = $derived(summarize ? summarize(calls) : countToolCallsByMeta(calls));
  // A refused call never ran and broke nothing, so only a failed one marks the run.
  let has_failed = $derived(calls.some((call) => call.status === "failed"));

  let group_element: HTMLDivElement | undefined = $state();
  let chip_button: HTMLButtonElement | undefined = $state();
  let summary_element: HTMLSpanElement | undefined = $state();
  let is_summary_shown = $state(true);

  // A summary cut to a character or two says nothing, so in a narrow window it drops out and
  // leaves the counts whole. It comes back once a few characters fit again; the two thresholds
  // differ so it never flickers between them.
  function fitSummary() {
    if (!group_element) return;

    const font_size = Number.parseFloat(getComputedStyle(group_element).fontSize) || 12;
    const shortest = font_size * 3;
    const text = summary_element?.querySelector<HTMLElement>(".truncate");

    if (is_summary_shown) {
      const is_cut = Boolean(text && text.scrollWidth > text.clientWidth);

      if (is_cut && (text?.clientWidth ?? 0) < shortest) is_summary_shown = false;
    } else {
      const room = group_element.clientWidth - (chip_button?.offsetWidth ?? 0);

      if (room >= shortest + font_size * 2) is_summary_shown = true;
    }
  }

  $effect(() => {
    const group = group_element;
    const button = chip_button;

    if (!group || !button) return;

    const observer = new ResizeObserver(fitSummary);

    observer.observe(group);
    observer.observe(button);
    return () => observer.disconnect();
  });

  // The label leaving fades over the one arriving and out of the layout, so the chip takes the new
  // label's width at once. Chip sizes to min-content, which collapses a grid stack to nothing.
  function fadeAway(node: HTMLElement) {
    node.style.position = "absolute";
    node.style.inset = "0";

    return motionFade(node, { duration: "quick" });
  }
</script>

<div
  bind:this={group_element}
  class={merge("max-w-full", classes)}
  data-chat-tool-group
  data-chat-box
>
  <button
    bind:this={chip_button}
    type="button"
    class="block w-fit max-w-full rounded-md focus-visible:ring-focus focus-visible:ring-primary focus-visible:outline-hidden"
    aria-expanded={open}
    onclick={() => (open = !open)}
  >
    <Chip color="gray" class="max-w-full">
      <span class="inline-flex min-w-0 items-center gap-1.5">
        <!-- A failed call wins over the check, never over the spinner. -->
        {#if is_running}
          <Spinner class="h-3.5 w-3.5 shrink-0" />
        {:else if has_failed}
          <CircleAlert class="h-3.5 w-3.5 shrink-0 text-red-900" />
        {:else}
          <Check class="h-3.5 w-3.5 shrink-0" />
        {/if}
        <span class="inline-flex shrink-0 items-center gap-1">
          <RollingNumber value={calls.length} />
          {calls.length === 1 ? "step" : "steps"}
        </span>
        {#if is_summary_shown}
          <span class="-mx-0.5 shrink-0" aria-hidden="true">·</span>
          <span bind:this={summary_element} class="flex min-w-0" data-chat-tool-group-summary>
            {#if is_running}
              <span class="relative flex min-w-0">
                {#key current_label}
                  <span class="truncate" in:motionFade={{ duration: "base" }} out:fadeAway>
                    {current_label}
                  </span>
                {/key}
              </span>
            {:else}
              <span class="truncate">
                {#if typeof summary === "string"}
                  {summary}
                {:else}
                  {#each summary as { kind, count, word }, index (kind)}
                    {index > 0 ? " · " : ""}<RollingNumber value={count} />
                    {word}
                  {/each}
                {/if}
              </span>
            {/if}
          </span>
        {/if}
        {#each marked as { status, count } (status)}
          <span class={["-ml-1 shrink-0", status === "failed" ? "text-red-900" : "text-gray-900"]}>
            · <RollingNumber value={count} />
            {status}
          </span>
        {/each}
        <ChevronDown
          class={merge(
            "h-3 w-3 shrink-0 transition-transform duration-[var(--motion-duration-base)] ease-[var(--motion-ease-out)] motion-reduce:transition-none",
            open ? "rotate-180" : ""
          )}
        />
      </span>
    </Chip>
  </button>
  {#if open}
    <!-- The run in order under the chip; each call still opens to its details. ChatThread stops
    following when this opens, so the run stays where it appears. -->
    <div
      class="mt-2 ml-1.5 flex flex-col items-start gap-1.5 border-l border-gray-alpha-300 pl-3"
      transition:motionSlide
    >
      {#each calls as call (call.id)}
        <ChatToolCall
          label={call.label}
          status={call.status}
          meta={call.meta}
          code={call.code}
          codeLabel={call.codeLabel}
          fields={call.fields}
          bind:open={
            () => openCallIds.includes(call.id),
            (is_open) => {
              openCallIds = is_open
                ? [...openCallIds, call.id]
                : openCallIds.filter((id) => id !== call.id);
            }
          }
        />
      {/each}
    </div>
  {/if}
</div>
