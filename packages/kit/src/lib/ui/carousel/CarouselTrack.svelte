<script lang="ts">
  import { untrack } from "svelte";
  import type { Snippet } from "svelte";
  import { prefersReducedMotion } from "svelte/motion";
  import { merge } from "../../utils/css.js";
  import { isScrolledInside, takeSwipes } from "../../utils/swipes.js";
  import type { SwipeEnd } from "../../utils/swipes.js";
  import CarouselNext from "./CarouselNext.svelte";
  import CarouselPrevious from "./CarouselPrevious.svelte";
  import { getContext } from "./context.svelte.js";

  // They sit on the content, not on the page, so they take no theme: frosted white with the content
  // blurred through it and a dark arrow, which reads on a white page and on a night sky alike, in a
  // light app or a dark viewer. They show while the pointer or focus is on the track, and always on
  // a screen with no hover.
  const OVERLAY_CONTROL_CLASS =
    "absolute top-1/2 -translate-y-1/2 rounded-full bg-white/85 opacity-0 shadow-md ring-1 ring-black/10 backdrop-blur-md transition-opacity hover:bg-white group-hover/carousel-track:opacity-100 group-focus-within/carousel-track:opacity-100 [@media(hover:none)]:opacity-100";

  type Props = {
    /** The CarouselItems, side by side; one shows at a time. */
    children: Snippet;
    /**
     * Previous and next over the sides, in a look that reads on any picture. Off to place
     * CarouselPrevious and CarouselNext elsewhere, such as in a footer. Default is `true`
     */
    showControls?: boolean;
    class?: string;
  };

  let { children, showControls = true, class: classes = "" }: Props = $props();

  const carousel = getContext();

  // The row follows a swipe (utils/swipes.js); let go, it moves on one item, or back.
  // How far a swipe moves the row before letting go moves it on: a share of an item, at most this.
  const MOVE_SHARE = 0.12;
  const MOVE_MAX_PX = 48;
  // A finger on a screen moves it on past a share of an item, or flicked.
  const FLICK_PX_PER_MS = 0.4;
  // How far the row gives at most past the first or last item.
  const EDGE_GIVE_MAX_PX = 24;

  // How far the row is pulled from its item, in pixels, while fingers hold it.
  let drag_px = $state(0);
  let is_held = $state(false);
  // A jump of more than one item (a thumbnail, Home), or a rush of moves (a held key), cuts to it:
  // only items near the one shown are drawn, so sliding there would pass empty ones.
  let is_jumping = $state(false);
  let last_index = untrack(() => carousel.index);

  $effect.pre(() => {
    const target = carousel.index;

    untrack(() => {
      if (Math.abs(target - last_index) > 1 || carousel.is_rushing) {
        is_jumping = true;
        requestAnimationFrame(() => requestAnimationFrame(() => (is_jumping = false)));
      }

      last_index = target;
    });
  });
  let viewport: HTMLDivElement | undefined = $state();

  // A side button goes away at the end it cannot move past. Focus on it when it does stays in the
  // track, so ← and → go on working.
  let had_focus = false;

  $effect.pre(() => {
    void carousel.index;

    had_focus = Boolean(viewport?.contains(document.activeElement));
  });

  $effect(() => {
    void carousel.index;

    if (had_focus && viewport && !viewport.contains(document.activeElement)) {
      viewport.focus({ preventScroll: true });
    }
  });

  // A clip moved away from stops playing.
  $effect(() => {
    const shown = carousel.index;

    carousel.items.forEach((item, at) => {
      if (at === shown) return;

      item.querySelectorAll("video, audio").forEach((media) => (media as HTMLMediaElement).pause());
    });
  });

  // Past the first or last item the row gives a little, less the further it is pulled, as a
  // native scroll does at its end, and never more than a few pixels.
  function readPull(offset: number, width: number) {
    const is_at_end =
      (offset < 0 && carousel.index === 0) || (offset > 0 && carousel.index === carousel.count - 1);

    if (!is_at_end) return Math.max(-width, Math.min(width, offset));

    const give = EDGE_GIVE_MAX_PX * (1 - Math.exp(-Math.abs(offset) / (EDGE_GIVE_MAX_PX * 3)));

    return Math.sign(offset) * give;
  }

  // Whether letting go moves the row on, forward or back, or lets it fall back to its item.
  function readStep({ moved, speed, isTouch }: SwipeEnd, width: number) {
    if (!isTouch) return Math.abs(moved) > readThreshold(width) ? Math.sign(moved) : 0;
    if (Math.abs(moved) > width / 6) return Math.sign(moved);

    return Math.abs(speed) > FLICK_PX_PER_MS ? Math.sign(speed) : 0;
  }

  function readThreshold(width: number) {
    return Math.min(width * MOVE_SHARE, MOVE_MAX_PX);
  }

  // The row moves by transform, never by scrolling, so it always rests on an item, and a frame's
  // page, which keeps the wheel over it, has no scroller of ours to hand a glide to.
  function takeGestures(node: HTMLDivElement) {
    const swipes = takeSwipes(node, {
      // Up and down stay the page's, and a sideways scroller inside an item (a wide table, a log)
      // takes the swipe while it can move.
      canTake: (axis, direction, target) =>
        axis === "x" &&
        carousel.count > 1 &&
        !isScrolledInside(target, { scope: node, axis, direction }),
      getThreshold: () => readThreshold(node.clientWidth),
      onmove(moved) {
        is_held = true;
        drag_px = -readPull(moved, node.clientWidth);
      },
      onend(end) {
        const step = readStep(end, node.clientWidth);

        is_held = false;
        drag_px = 0;

        if (step !== 0) carousel.move(step);

        return step !== 0;
      }
    });

    const release_swipes = carousel.takeSwipes(swipes.onwheel);

    return () => {
      release_swipes();
      swipes.destroy();
    };
  }
</script>

<!-- Up and down stay the page's on a screen; sideways is the track's. Focusable, so ← and → reach a
     carousel on a page as well as one in a dialog. No ring: focus shows the side buttons, and the
     shown item and its thumbnail move with the keys. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
  bind:this={viewport}
  class={merge(
    "group/carousel-track relative min-h-0 touch-pan-y overflow-hidden outline-hidden",
    classes
  )}
  tabindex="0"
  data-tg-carousel-track
  {@attach takeGestures}
>
  <div
    class={[
      "flex h-full",
      is_held || is_jumping || prefersReducedMotion.current
        ? ""
        : "transition-transform duration-[var(--motion-duration-base)] ease-[var(--motion-ease-out)]"
    ]}
    style:transform={`translateX(calc(${-carousel.index * 100}% + ${drag_px}px))`}
  >
    {@render children()}
  </div>

  {#if showControls && carousel.count > 1}
    <!-- Each shows only where there is somewhere to go. -->
    {#if carousel.index > 0}
      <CarouselPrevious class="{OVERLAY_CONTROL_CLASS} left-3" iconClass="text-black" />
    {/if}
    {#if carousel.index < carousel.count - 1}
      <CarouselNext class="{OVERLAY_CONTROL_CLASS} right-3" iconClass="text-black" />
    {/if}
  {/if}
</div>
