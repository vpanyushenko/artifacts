<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import type { Snippet } from "svelte";
  import { prefersReducedMotion } from "svelte/motion";
  import { isScrolledInside, takeSwipes } from "../../utils/swipes.js";
  import type { SwipeAxis, SwipeEnd } from "../../utils/swipes.js";

  // The months a calendar swipes through, or its years. Three stay drawn, the one shown and its
  // neighbours, and a swipe moves only the strip's transform. The one that comes in at the far end
  // is drawn once the strip rests, in the panel the one at the other end leaves.
  type Props = {
    /** The month shown, counted from year 0, or the year. */
    index: number;
    /** The one nearest the middle while the strip moves, for the calendar's heading. */
    passing?: number;
    isReachable?: (index: number) => boolean;
    /** The strip rests on another one: show it. */
    onsettle: (index: number) => void;
    /** Its days; only the shown one's can be tabbed to, its first stop a `tabindex` of 0. */
    panel: Snippet<[index: number, is_shown: boolean]>;
  };

  let { index, passing = $bindable(), isReachable = () => true, onsettle, panel }: Props = $props();

  untrack(() => (passing = index));

  // More than the 8px the viewport shows past the days, so a neighbour never peeks in at rest.
  const GAP_PX = 16;
  // How far a swipe goes before letting go moves it on: a share of a month, at most this.
  const MOVE_SHARE = 0.12;
  const MOVE_MAX_PX = 48;
  // How far the strip gives where there is no month to go to.
  const EDGE_GIVE_PX = 24;
  // A critically damped spring that takes over at the swipe's own speed: it settles in about 0.4 s
  // and never passes the month it lands on.
  const SPRING_PER_MS = 0.022;
  const FRAME_STEP_MS = 10;
  const SLIDE_MAX_MS = 700;
  const RESTING_PX = 0.3;
  const ARRIVED_PX = 3;

  let viewport: HTMLDivElement | undefined = $state();
  let strip: HTMLDivElement | undefined = $state();
  let cover: HTMLDivElement | undefined = $state();

  // Panels stand at their distance from `origin`, so the strip rests anywhere and its transform
  // stays as it is while the month shown changes under it.
  let origin = $state(untrack(() => index));
  let axis: SwipeAxis = $state("x");
  let drawn = $derived([index - 1, index, index + 1]);
  // In a popover with nothing more to scroll, a finger's drag up or down is the strip's too.
  let is_vertical_free = $state(false);

  const size = { x: 0, y: 0 };
  // The one the strip rests on or slides to, and how far past it the strip is.
  let target = untrack(() => index);
  // The last one it was given or asked to be shown, which tells a change from outside from its own.
  let settled = untrack(() => index);
  let offset = 0;
  let caught_offset = 0;
  let slide: { animation: Animation; from: number; speed: number } | null = null;
  let timers: ReturnType<typeof setTimeout>[] = [];

  function readPitch() {
    return size[axis] + GAP_PX;
  }

  function readTransform(at_offset: number) {
    const px = -((target - origin) * readPitch() + at_offset);

    return axis === "x" ? `translate3d(${px}px, 0, 0)` : `translate3d(0, ${px}px, 0)`;
  }

  function place() {
    if (strip) strip.style.transform = readTransform(offset);
  }

  function readPassing() {
    const nearest = target + Math.round(offset / readPitch());

    if (passing !== nearest) passing = nearest;
  }

  // Days passing under a pointer that stays still would light up one after another.
  function coverDays(is_covered: boolean) {
    if (cover) cover.style.pointerEvents = is_covered ? "auto" : "none";
  }

  function readSpring({ from, speed }: { from: number; speed: number }, at: number) {
    return (from + (speed + SPRING_PER_MS * from) * at) * Math.exp(-SPRING_PER_MS * at);
  }

  function clearTimers() {
    for (const timer of timers) clearTimeout(timer);

    timers = [];
  }

  // Stops where the strip is, so a swipe that catches it goes on from there.
  function stopSlide() {
    clearTimers();

    if (!slide) return;

    const { animation } = slide;

    offset = readSpring(slide, Number(animation.currentTime ?? 0));
    slide = null;
    animation.onfinish = null;
    animation.cancel();
  }

  function settle() {
    if (!viewport || index === target) return;

    settled = target;
    onsettle(target);
  }

  // Drawing a month waits until the frame before it is on screen.
  function settleAfterPaint() {
    requestAnimationFrame(() => setTimeout(settle));
  }

  function restOn(next: number) {
    stopSlide();
    target = next;
    offset = 0;
    place();
    readPassing();
    coverDays(false);
  }

  function startSlide(speed: number) {
    if (!strip || prefersReducedMotion.current || Math.abs(offset) < RESTING_PX) {
      restOn(target);
      settle();
      return;
    }

    // Any faster and the spring would pass the month.
    const speed_max = SPRING_PER_MS * Math.abs(offset);
    const spring = { from: offset, speed: Math.max(-speed_max, Math.min(speed_max, speed)) };
    const frames: Keyframe[] = [];
    let duration = 0;
    let passed_at = 0;
    let arrived_at = 0;

    while (duration < SLIDE_MAX_MS) {
      const position = readSpring(spring, duration);

      if (Math.abs(position) < RESTING_PX) break;
      if (Math.abs(position) > readPitch() / 2) passed_at = duration;
      if (Math.abs(position) > ARRIVED_PX) arrived_at = duration;

      frames.push({ transform: readTransform(position) });
      duration += FRAME_STEP_MS;
    }

    frames.push({ transform: readTransform(0) });

    // Its own style is already where the slide ends, so nothing changes as the slide finishes.
    offset = 0;
    place();

    const animation = strip.animate(frames, { duration, easing: "linear" });

    slide = { animation, ...spring };

    animation.onfinish = () => {
      slide = null;
      coverDays(false);
      settleAfterPaint();
    };

    timers = [
      setTimeout(() => (passing = target), passed_at),
      setTimeout(() => coverDays(false), arrived_at)
    ];
  }

  function onstart(next_axis: SwipeAxis) {
    stopSlide();
    coverDays(true);

    if (next_axis !== axis) {
      offset = 0;
      origin = target;
      axis = next_axis;
    }

    caught_offset = offset;
    place();

    // Caught before it rested: the month past the one it was going to isn't drawn yet.
    if (index !== target) settleAfterPaint();
  }

  function onmove(moved: number) {
    if (prefersReducedMotion.current) return;

    const pitch = readPitch();
    const pulled = Math.max(-pitch, Math.min(pitch, caught_offset + moved));
    const direction = Math.sign(pulled);
    const is_at_end = direction !== 0 && !isReachable(target + direction);
    const give = EDGE_GIVE_PX * (1 - Math.exp(-Math.abs(pulled) / (EDGE_GIVE_PX * 3)));

    offset = is_at_end ? direction * give : pulled;
    place();
    readPassing();
  }

  // It goes on in the swipe's direction, unless the fingers turned back, and else to the nearest.
  function readStep(moved: number, speed: number) {
    const direction = Math.sign(moved);
    const is_turned_back = speed !== 0 && Math.sign(speed) !== direction;

    if (Math.abs(moved) > getThreshold() && !is_turned_back) return direction;

    const nearest = Math.round(offset / readPitch());

    return Math.sign(nearest) === direction ? nearest : 0;
  }

  function onend({ moved, speed }: SwipeEnd) {
    const step = readStep(moved, speed);
    const has_moved_on = step !== 0 && isReachable(target + step);

    if (has_moved_on) {
      // Its neighbour past the last one has to be drawn before the strip goes there.
      settle();
      target += step;
      offset -= step * readPitch();
    }

    startSlide(speed);

    return has_moved_on;
  }

  function getThreshold() {
    return Math.min(size[axis] * MOVE_SHARE, MOVE_MAX_PX);
  }

  /** Ends a slide where it was going, so an arrow or a key goes on from there. */
  export function land() {
    if (index === target) return;

    restOn(target);
    settle();
  }

  // The month changed from outside: an arrow, a key, a pick.
  $effect.pre(() => {
    const shown = index;

    untrack(() => {
      if (shown === settled) return;

      settled = shown;
      origin = shown;
      restOn(shown);
    });
  });

  // Focus on a day goes along to the month that comes in, never stays on one out of sight.
  $effect(() => {
    void index;

    if (!viewport?.querySelector("[aria-hidden='true'] :focus")) return;

    viewport
      .querySelector<HTMLElement>("[data-tg-month-shown] [tabindex='0']")
      ?.focus({ preventScroll: true });
  });

  // In a popover the whole of it is the calendar's, its edges too, and a swipe up or down goes
  // through the months once the popover has no more of its own to scroll. On a page up and down stay
  // the page's.
  function takeMonthSwipes(node: HTMLDivElement) {
    const popover = node.closest<HTMLElement>("[data-tg-popover-surface]");
    const scope = popover ?? node.parentElement ?? node;

    const swipes = takeSwipes(scope, {
      canTake: (along, direction, under) =>
        (along === "x" || popover !== null) &&
        !isScrolledInside(under, { scope, axis: along, direction }),
      getThreshold,
      onstart,
      onmove,
      onend
    });

    const resize_observer = new ResizeObserver((entries) => {
      const strip_entry = entries.find((entry) => entry.target === node);

      if (strip_entry) {
        size.x = strip_entry.contentRect.width;
        size.y = strip_entry.contentRect.height;

        if (!slide) place();
      }

      is_vertical_free = popover !== null && popover.scrollHeight <= popover.clientHeight + 1;
    });

    resize_observer.observe(node);

    if (popover) resize_observer.observe(popover);

    return () => {
      swipes.destroy();
      resize_observer.disconnect();
    };
  }

  onDestroy(clearTimers);
</script>

<!-- Cut off 8px past the days, so their edge line and focus ring show and a month slides out at the
     popover's own edge. That edge lets presses through to what's beside the days. -->
<div
  bind:this={viewport}
  class="pointer-events-none relative -m-2 overflow-clip p-2"
  style:touch-action={is_vertical_free ? "pinch-zoom" : "pan-y pinch-zoom"}
  data-tg-month-strip
  {@attach takeMonthSwipes}
>
  <div class="pointer-events-auto grid will-change-transform" bind:this={strip}>
    <!-- Three panels, each keeping its elements as the months go round them. -->
    {#each drawn as month (month % 3)}
      {@const distance = `calc(${month - origin} * (100% + ${GAP_PX}px))`}
      <div
        class="col-start-1 row-start-1 min-w-0 will-change-transform"
        style:transform={axis === "x"
          ? `translate3d(${distance}, 0, 0)`
          : `translate3d(0, ${distance}, 0)`}
        aria-hidden={month === index ? undefined : "true"}
        data-tg-month-shown={month === index ? "" : undefined}
      >
        {@render panel(month, month === index)}
      </div>
    {/each}
  </div>
  <div class="pointer-events-none absolute inset-0 z-20" bind:this={cover}></div>
</div>
