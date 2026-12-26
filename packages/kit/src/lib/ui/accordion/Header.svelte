<script lang="ts">
  import type { Snippet } from "svelte";
  import { IconChevronDown } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { watchReaderScrolls } from "../../utils/reader-scrolls.js";
  import { getContext } from "./context.svelte.js";

  type Props = { children?: Snippet; class?: string; title?: string };

  let { children, class: classes = "", title = "" }: Props = $props();

  const ctx = getContext();
</script>

<button
  id={ctx.header_id}
  type="button"
  aria-expanded={ctx.value}
  aria-controls={ctx.body_id}
  class={merge(
    // Same background open or closed. A transparent open header left the section with no container
    // at all, because the body's panel colour matches the page it sits on in the light theme. Only
    // the bottom rounding changes, so an open header joins its body as one block. As wide as its
    // section, it lights under a press as on hover and never shrinks.
    `tg-hoverable flex w-full items-center justify-between gap-3 bg-gray-100 px-4 py-3 text-left hover:bg-hover focus-visible:ring-focus focus-visible:ring-primary focus-visible:outline-hidden active:bg-hover ${ctx.value ? "rounded-t-lg" : "rounded-lg"}`,
    classes
  )}
  onclick={() => {
    // From the press on, a scroll of a panel around the section is the reader's, so its reveal yields.
    if (!ctx.value) watchReaderScrolls();

    ctx.opened_by_header_at = ctx.value ? null : performance.now();
    ctx.value = !ctx.value;
  }}
>
  {#if title}
    <p class="min-w-0 font-semibold">{title}</p>
  {/if}

  {@render children?.()}

  <IconChevronDown
    class={merge(
      "h-4 w-4 shrink-0 stroke-2 transition-transform duration-[var(--motion-duration-base)] ease-[var(--motion-ease-out)] motion-reduce:transition-none",
      ctx.value ? "" : "rotate-180"
    )}
  />
</button>
