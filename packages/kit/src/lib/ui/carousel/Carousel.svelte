<script lang="ts">
  import { untrack } from "svelte";
  import type { Snippet } from "svelte";
  import { merge } from "../../utils/css.js";
  import { findTopLayer } from "../../utils/overlay-stack.js";
  import { setCarouselContext } from "./context.svelte.js";

  type Props = {
    /** The item shown, from 0. A swipe, ← and →, CarouselPrevious and CarouselNext move it. */
    index?: number;
    ariaLabel?: string;
    /**
     * A CarouselTrack of CarouselItems, and the parts around it anywhere inside: CarouselPrevious,
     * CarouselNext, CarouselCount, such as in a Modal's header and footer.
     */
    children: Snippet;
    class?: string;
  };

  let {
    index = $bindable(0),
    ariaLabel = "Carousel",
    children,
    class: classes = ""
  }: Props = $props();

  let root: HTMLDivElement | undefined = $state();
  // The items in the order they sit on the page, which is the order they slide in.
  let items: HTMLElement[] = $state([]);

  // A move that lands while the one before is still sliding (a held key, quick clicks) is a rush:
  // the track cuts to it and the thumbnails keep up at once. Sliding from midway would pass items
  // that are not drawn, and a strip easing in on every step never gets up to speed.
  const RUSH_MS = 250;

  let moved_at = 0;
  let is_rushing = $state(false);
  let last_index = untrack(() => index);

  $effect.pre(() => {
    const target = index;

    untrack(() => {
      if (target === last_index) return;

      const now = performance.now();

      is_rushing = now - moved_at < RUSH_MS;
      moved_at = now;
      last_index = target;
    });
  });

  function move(step: number) {
    index = Math.min(Math.max(index + step, 0), Math.max(items.length - 1, 0));
  }

  // The track's swipe, which a part whose wheel events never reach it (a page in a frame) hands
  // its sideways ones to.
  let swipe_handler: ((event: WheelEvent) => void) | null = null;

  setCarouselContext({
    get index() {
      return index;
    },
    set index(value) {
      index = value;
    },
    get count() {
      return items.length;
    },
    get is_rushing() {
      return is_rushing;
    },
    get items() {
      return items;
    },
    move,
    swipe(event) {
      swipe_handler?.(event);
    },
    takeSwipes(handler) {
      swipe_handler = handler;

      return () => {
        if (swipe_handler === handler) swipe_handler = null;
      };
    },
    // Called from each item's attachment: the list is read untracked, or every item registering
    // would run every other item's registration again.
    register(item) {
      untrack(() => {
        items = [...items, item].sort((first, second) =>
          first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
        );
      });

      return () => {
        untrack(() => {
          items = items.filter((registered) => registered !== item);
        });
      };
    }
  });

  // An item that goes away never leaves the index past the end.
  $effect(() => {
    if (items.length > 0 && index > items.length - 1) index = items.length - 1;
  });

  // A field, a clip or a slider keeps its own arrows: a clip seeks with them.
  function isTakingArrows(target: EventTarget | null) {
    if (!(target instanceof HTMLElement)) return false;

    return (
      target.isContentEditable ||
      target.closest("input, textarea, select, video, audio, [role='slider']") !== null
    );
  }

  // ← and → move it while it is in the layer on top, a dialog it is in or the page; on the page,
  // only while focus is in it, so two on a page never move together.
  function keydown(event: KeyboardEvent) {
    if (!root || event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    if (isTakingArrows(event.target)) return;

    const layer = findTopLayer()?.element;

    if (layer && !layer.contains(root)) return;
    if (!layer && !root.contains(document.activeElement)) return;

    event.preventDefault();
    move(event.key === "ArrowLeft" ? -1 : 1);
  }
</script>

<svelte:window onkeydown={keydown} />

<div
  bind:this={root}
  class={merge("min-h-0", classes)}
  role="region"
  aria-roledescription="carousel"
  aria-label={ariaLabel}
  data-tg-carousel
>
  {@render children()}
</div>
