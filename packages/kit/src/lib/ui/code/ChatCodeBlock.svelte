<script lang="ts">
  import { ChevronDown } from "@lucide/svelte";
  import type { Snippet } from "svelte";
  import { merge } from "../../utils/css.js";
  import { motionHeightChange } from "../../utils/motion.js";
  import CopyButton from "../button/CopyButton.svelte";
  import { CODE_LINES_WRAP_CLASSES, readHighlightedLines } from "./code-lines.js";

  type Props = {
    /** The language its header names, or "Code" when empty. */
    language?: string;
    /** Its lines as written, which Copy copies. */
    text: string;
    /**
     * Its lines as markup, one per line of text: the same characters, escaped, in the app's token
     * spans, such as shiki's css-variables theme, whose colors the block sets. Plain text when
     * absent, or when they are not as many as the text's lines.
     */
    lines?: string[] | null;
    /**
     * Text pasted into a message (a log, a stack trace) rather than code: its header counts its
     * lines in place of a language, and it is never highlighted.
     */
    isPasted?: boolean;
    /** Drawn in the header before Copy, such as an app's action on the code. */
    actions?: Snippet;
    /** Whether it shows every line; bind it to keep it open across a thread's visits. */
    open?: boolean;
    class?: string;
  };

  let {
    language = "",
    text,
    lines = undefined,
    isPasted = false,
    actions = undefined,
    open = $bindable(false),
    class: classes = ""
  }: Props = $props();

  // Closed, it shows four drawn lines, a wrapped line counting as the lines it takes.
  const PREVIEW_LINES = 4;
  // Open past this many lines, it scrolls inside itself instead of stretching the thread.
  const OPEN_MAX_LINES = 20;
  const FADE = "linear-gradient(to bottom, black 70%, transparent)";

  let element: HTMLDivElement | undefined = $state();
  let pre_element: HTMLPreElement | undefined = $state();
  let preview_measure: HTMLDivElement | undefined = $state();
  let text_lines = $derived(text.split("\n"));
  let markup_lines = $derived(isPasted ? null : readHighlightedLines(text, lines));
  // The written lines the closed preview shows at least the start of: fewer than four when the
  // first ones wrap.
  let lines_in_preview = $state(PREVIEW_LINES);
  let hidden_count = $derived(text_lines.length - Math.min(lines_in_preview, text_lines.length));
  let shown_count = $derived(open ? text_lines.length : PREVIEW_LINES);
  // Whether the first lines, wrapped, already reach past the preview: kept from the last closed
  // look, so an opened block still offers Show less.
  let is_cut_by_wrap = $state(false);
  let is_cut = $derived(hidden_count > 0 || is_cut_by_wrap);
  let toggle_label = $derived.by(() => {
    if (open) return "Show less";
    // Four lines or fewer, cut only by their wrapping, have no lines as written left to count.
    if (hidden_count <= 0) return "Show more";
    if (hidden_count === 1) return "Show 1 more line";

    return `Show ${hidden_count} more lines`;
  });

  // How many written lines start inside the preview's drawn lines, each laid out apart at the
  // preview's width, so a wrapped one counts as the lines it takes.
  function countLinesInPreview(line_height: number) {
    if (!preview_measure) return PREVIEW_LINES;

    let drawn = 0;
    let count = 0;

    for (const line of Array.from(preview_measure.children)) {
      if (drawn >= PREVIEW_LINES) break;

      count += 1;
      drawn += Math.max(1, Math.round((line as HTMLElement).offsetHeight / line_height));
    }

    return count;
  }

  // The preview's lines, wrapped at the block's width, read again as the width or the text changes
  // (the clipped lines keep their height as a line grows past it).
  $effect(() => {
    const pre = pre_element;

    void text;

    if (!pre || open) return;

    const line_height = Number.parseFloat(getComputedStyle(pre).lineHeight) || 20;
    const observer = new ResizeObserver(() => {
      is_cut_by_wrap = pre.scrollHeight > PREVIEW_LINES * line_height + 1;
      lines_in_preview = countLinesInPreview(line_height);
    });

    observer.observe(pre);

    return () => observer.disconnect();
  });
</script>

<div
  bind:this={element}
  class={merge("overflow-hidden rounded-lg bg-background-100 ring-1 ring-gray-alpha-300", classes)}
  data-chat-pasted-block={isPasted ? "" : undefined}
  data-chat-code-block={isPasted ? undefined : ""}
>
  <div class="flex items-center justify-between gap-2 py-1 pr-1 pl-3 text-xs text-gray-900">
    {#if isPasted}
      <span>Pasted text · {text_lines.length} {text_lines.length === 1 ? "line" : "lines"}</span>
    {:else}
      <span class="font-mono">{language || "Code"}</span>
    {/if}
    <div class="flex shrink-0 items-center gap-1">
      {@render actions?.()}
      <CopyButton {text} size="small" />
    </div>
  </div>
  <div
    class={[
      "relative border-t border-gray-alpha-200 px-3 py-2 font-mono text-xs leading-5 text-gray-1000",
      open ? "overflow-y-auto" : "overflow-hidden"
    ]}
    style:max-height={open ? `calc(${OPEN_MAX_LINES * 1.25 + 1}rem + 1px)` : undefined}
    style:mask-image={open || !is_cut ? undefined : FADE}
  >
    <!-- Kept on one line, as the pre shows every space it is given. Closed, the lines themselves
         stop at four, so no part of a fifth shows in the padding under them. -->
    <!-- prettier-ignore -->
    <pre bind:this={pre_element} class={merge("m-0", CODE_LINES_WRAP_CLASSES, open ? "" : "overflow-hidden")} style:max-height={open ? undefined : `${PREVIEW_LINES * 1.25}rem`}>{#if markup_lines}{@html markup_lines.slice(0, shown_count).join("\n")}{:else}{text_lines.slice(0, shown_count).join("\n")}{/if}</pre>
    {#if !open}
      <!-- The preview's written lines, each apart at its width, for counting the ones it shows. -->
      <div
        bind:this={preview_measure}
        aria-hidden="true"
        class={merge("invisible absolute inset-x-3 top-0", CODE_LINES_WRAP_CLASSES)}
      >
        {#each text_lines.slice(0, PREVIEW_LINES) as line, index (index)}
          <div>{line || " "}</div>
        {/each}
      </div>
    {/if}
  </div>
  {#if is_cut}
    <button
      type="button"
      class="js-tg-nohide-dropdown tg-touch-code-more flex w-full items-center justify-center gap-1 border-t border-gray-alpha-200 py-1.5 text-xs font-medium text-gray-900 hover:bg-hover hover:text-gray-1000 focus-visible:ring-focus focus-visible:ring-primary focus-visible:outline-hidden focus-visible:ring-inset"
      aria-expanded={open}
      onclick={() => motionHeightChange(element, () => (open = !open))}
    >
      {toggle_label}
      <ChevronDown class={merge("h-3 w-3", open ? "rotate-180" : "")} />
    </button>
  {/if}
</div>
