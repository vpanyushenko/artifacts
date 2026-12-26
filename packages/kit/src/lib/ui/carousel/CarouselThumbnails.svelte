<script lang="ts">
  import { untrack } from "svelte";
  import type { Snippet } from "svelte";
  import { merge } from "../../utils/css.js";
  import { getContext } from "./context.svelte.js";

  type Props = {
    /**
     * Each item's picture, in the items' order: drawn whole over a blur of itself, as the items
     * are. An item with none takes `thumbnail`, such as a clip's or a page's own tile.
     */
    sources?: (string | null | undefined)[];
    /** An item's small preview where it has no picture in `sources`. */
    thumbnail?: Snippet<[number]>;
    /** Each thumbnail's name for a screen reader, such as its file's. Default is "3 of 8" */
    label?: (at: number) => string;
    class?: string;
  };

  let {
    sources = [],
    thumbnail = undefined,
    label = undefined,
    class: classes = ""
  }: Props = $props();

  // How far the strip's ends fade when there are more thumbnails past them.
  const EDGE_FADE_PX = 24;

  const carousel = getContext();

  let strip: HTMLDivElement | undefined = $state();
  let has_more_before = $state(false);
  let has_more_after = $state(false);

  function measureEnds() {
    if (!strip) return;

    has_more_before = strip.scrollLeft > 1;
    has_more_after = strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 1;
  }

  function watchEnds(node: HTMLDivElement) {
    measureEnds();

    const observer = new ResizeObserver(measureEnds);

    observer.observe(node);
    return () => observer.disconnect();
  }

  // The item shown keeps its thumbnail in view, the strip alone scrolling to it, never the page.
  $effect(() => {
    const shown = carousel.index;
    const cell = strip?.querySelector(`[data-tg-carousel-thumbnail="${shown}"]`);

    if (!strip || !(cell instanceof HTMLElement)) return;

    // Focus in the strip goes along with the shown one.
    if (strip.contains(document.activeElement)) cell.focus({ preventScroll: true });

    const strip_rect = strip.getBoundingClientRect();
    const rect = cell.getBoundingClientRect();
    const room = EDGE_FADE_PX + 8;
    // In a rush of moves the strip jumps along with them; easing in on every step it would trail.
    const behavior = untrack(() => carousel.is_rushing) ? "instant" : "smooth";

    if (rect.left < strip_rect.left + room) {
      strip.scrollTo({ left: strip.scrollLeft + rect.left - strip_rect.left - room, behavior });
    } else if (rect.right > strip_rect.right - room) {
      strip.scrollTo({ left: strip.scrollLeft + rect.right - strip_rect.right + room, behavior });
    }
  });

  let fade = $derived(
    `linear-gradient(to right, ${has_more_before ? "transparent" : "black"}, black ${EDGE_FADE_PX}px, black calc(100% - ${EDGE_FADE_PX}px), ${has_more_after ? "transparent" : "black"})`
  );
</script>

<!-- Room on every side for the shown thumbnail's outline, which the strip's scroll would clip. -->
<div
  bind:this={strip}
  class={merge(
    "flex min-w-0 [scrollbar-width:none] gap-2 overflow-x-auto p-1 [&::-webkit-scrollbar]:hidden",
    classes
  )}
  style:mask-image={fade}
  onscroll={measureEnds}
  data-tg-carousel-thumbnails
  {@attach watchEnds}
>
  {#each { length: carousel.count } as _, at (at)}
    {@const is_shown = at === carousel.index}
    {@const source = sources[at]}
    <!-- The shown one is outlined in the primary color, clear of its edge; the rest are dimmed.
         One Tab stop, on the shown one: ← and → move the carousel and focus goes along, so the
         outline the keys show and the one shown are the same. -->
    <button
      type="button"
      tabindex={is_shown ? 0 : -1}
      class={[
        "relative h-12 w-16 shrink-0 overflow-hidden rounded-md bg-gray-200 outline-offset-2 transition-opacity",
        is_shown ? "outline outline-focus outline-primary" : "opacity-50 hover:opacity-90"
      ]}
      aria-label={label?.(at) ?? `${at + 1} of ${carousel.count}`}
      aria-current={is_shown ? "true" : undefined}
      data-tg-carousel-thumbnail={at}
      onclick={() => (carousel.index = at)}
    >
      {#if source}
        <img
          src={source}
          alt=""
          loading="lazy"
          aria-hidden="true"
          class="absolute inset-0 h-full w-full scale-125 object-cover opacity-60 blur-xs"
        />
        <img src={source} alt="" loading="lazy" class="relative h-full w-full object-contain" />
      {:else if thumbnail}
        {@render thumbnail(at)}
      {:else}
        <span class="flex h-full w-full items-center justify-center text-xs text-gray-900">
          {at + 1}
        </span>
      {/if}
    </button>
  {/each}
</div>
