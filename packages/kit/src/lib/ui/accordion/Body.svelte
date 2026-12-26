<script lang="ts">
  import type { Snippet } from "svelte";
  import { merge } from "../../utils/css.js";
  import { motionSlide } from "../../utils/motion.js";
  import { isReaderScrollingSince } from "../../utils/reader-scrolls.js";
  import { getContext } from "./context.svelte.js";

  type Props = { children?: Snippet; class?: string };

  let { children, class: classes = "" }: Props = $props();

  const ctx = getContext();

  // A section opened at the bottom of a scrolling panel would otherwise unfold out of sight. The whole
  // section scrolls, so a body taller than the panel keeps its header in view. A reader who scrolled
  // a panel around it since the press that opened it took over, and is left where they are.
  function revealOpenedSection() {
    const opened_at = ctx.opened_by_header_at;

    if (opened_at === null) return;

    ctx.opened_by_header_at = null;

    const section = document.getElementById(ctx.root_id);

    if (section && isReaderScrollingSince(section, opened_at)) return;

    const is_reduced_motion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    section?.scrollIntoView({
      block: "nearest",
      behavior: is_reduced_motion ? "auto" : "smooth"
    });
  }

  // A section closed before it finished opening never reaches `introend`, so the next opening by
  // code would scroll.
  function clearOpenedByHeader() {
    ctx.opened_by_header_at = null;
  }
</script>

{#if ctx.value}
  <div
    id={ctx.body_id}
    role="region"
    aria-labelledby={ctx.header_id}
    class={merge("rounded-b-lg bg-gray-100 px-4 py-3", classes)}
    transition:motionSlide
    onintroend={revealOpenedSection}
    onoutrostart={clearOpenedByHeader}
  >
    {@render children?.()}
  </div>
{/if}
