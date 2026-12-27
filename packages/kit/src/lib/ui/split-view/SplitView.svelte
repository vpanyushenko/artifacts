<script lang="ts">
  import type { Snippet } from "svelte";
  import { prefersReducedMotion } from "svelte/motion";
  import { merge } from "../../utils/css.js";
  import { readMotionTiming } from "../../utils/motion.js";
  import ResizeHandle from "./ResizeHandle.svelte";

  type Props = {
    /** The half on the left, or on top. */
    first: Snippet;
    /** The half that takes the rest of the room. */
    second: Snippet;
    /** Names the divider for a screen reader by what it resizes, such as "Resize the chat". */
    label: string;
    direction?: "row" | "column";
    /**
     * The first half's share of the room, 0 to 1. Bound, it follows the divider as it moves, for
     * the app to keep. A window too narrow for it leaves it as it is, so a wider one gives it back.
     */
    share?: number;
    /** Where the divider starts, and where a double-click puts it back. */
    startShare?: number;
    /** The smallest each half gets, in pixels. Without room for both, they share it in proportion. */
    minFirst?: number;
    minSecond?: number;
    /** Narrower than this, in pixels, it shows one half at a time, the one `shown` names. */
    oneBelow?: number;
    shown?: "first" | "second";
    /** Drawn above the halves while one shows at a time, such as tabs that set `shown`. */
    switcher?: Snippet;
    class?: string;
  };

  let {
    first,
    second,
    label,
    direction = "row",
    startShare = 0.5,
    share = $bindable(startShare),
    minFirst = 0,
    minSecond = 0,
    oneBelow = 0,
    shown = "first",
    switcher = undefined,
    class: classes = ""
  }: Props = $props();

  const HANDLE_PX = 1;
  const component_id = $props.id();
  const first_id = `${component_id}-first`;

  let halves_element: HTMLDivElement | undefined = $state();
  let width = $state(0);
  let height = $state(0);
  let is_dragging = $state(false);
  let share_at_hold = 0;
  let glide_frame = 0;

  let is_row = $derived(direction === "row");
  let room = $derived(is_row ? width : height);
  let is_one = $derived(width > 0 && width < oneBelow);
  // The first half's share where the room can't hold both smallest sizes.
  let tight_share = $derived(minFirst + minSecond > 0 ? minFirst / (minFirst + minSecond) : 0.5);
  let low = $derived(room > 0 ? Math.min(minFirst / room, tight_share) : 0);
  let high = $derived(room > 0 ? Math.max(1 - (minSecond + HANDLE_PX) / room, tight_share) : 1);
  let drawn_share = $derived(keepWithin(share));

  // The same limits in CSS, so the halves follow a resize in the browser's own layout.
  let first_size = $derived(
    `clamp(min(${minFirst}px, ${tight_share * 100}%), ${share * 100}%, max(100% - ${minSecond + HANDLE_PX}px, ${tight_share * 100}%))`
  );

  $effect(() => () => cancelAnimationFrame(glide_frame));

  function keepWithin(wanted_share: number) {
    return Math.min(high, Math.max(low, wanted_share));
  }

  function holdShare() {
    cancelAnimationFrame(glide_frame);
    share_at_hold = drawn_share;
    is_dragging = true;
  }

  function dragShare(distance_px: number) {
    if (room > 0) share = keepWithin(share_at_hold + distance_px / room);
  }

  function stepShare(percent: number) {
    cancelAnimationFrame(glide_frame);
    share = keepWithin(percent / 100);
  }

  function resetShare() {
    cancelAnimationFrame(glide_frame);

    if (!halves_element || prefersReducedMotion.current) {
      share = startShare;

      return;
    }

    const { duration, easing } = readMotionTiming(halves_element);
    const from = drawn_share;
    const started_at = performance.now();

    function glide(now: number) {
      if (now - started_at >= duration) {
        share = startShare;

        return;
      }

      share = from + (startShare - from) * easing(Math.max(0, now - started_at) / duration);
      glide_frame = requestAnimationFrame(glide);
    }

    glide_frame = requestAnimationFrame(glide);
  }
</script>

<div class={merge("flex h-full min-h-0 w-full min-w-0 flex-col", classes)} data-tg-split-view>
  {#if is_one}{@render switcher?.()}{/if}
  <div
    bind:this={halves_element}
    bind:clientWidth={width}
    bind:clientHeight={height}
    class={merge("flex min-h-0 flex-1", is_row ? "flex-row" : "flex-col")}
  >
    <!-- The halves let the pointer through while the divider is held, so a frame in one of them
         never takes it. Both stay in the page while one shows, so neither loses its state. -->
    <div
      id={first_id}
      class={merge(
        "min-h-0 min-w-0 overflow-hidden",
        is_one ? "flex-1" : "shrink-0 grow-0",
        is_one && shown !== "first" ? "hidden" : "",
        is_dragging ? "pointer-events-none select-none" : ""
      )}
      style:flex-basis={is_one ? undefined : first_size}
    >
      {@render first()}
    </div>
    {#if !is_one}
      <ResizeHandle
        {label}
        controls={first_id}
        orientation={is_row ? "vertical" : "horizontal"}
        value={drawn_share * 100}
        min={low * 100}
        max={high * 100}
        ondragstart={holdShare}
        ondrag={dragShare}
        ondragend={() => {
          is_dragging = false;
        }}
        onstep={stepShare}
        onreset={resetShare}
      />
    {/if}
    <div
      class={merge(
        "min-h-0 min-w-0 flex-1 overflow-hidden",
        is_one && shown !== "second" ? "hidden" : "",
        is_dragging ? "pointer-events-none select-none" : ""
      )}
    >
      {@render second()}
    </div>
  </div>
</div>
