<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { Button } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import type { TimeLeft } from "../../utils/time-left.svelte.js";

  /**
   * A small button with the time left to press it: a ring before its label that empties as the time
   * goes, in the label's color. It draws from CSS alone, held with the time, and a screen reader
   * never hears it.
   */
  type Props = {
    time: TimeLeft;
    label: string;
    /** Its label shimmers while what it did is on its way. */
    isShimmering?: boolean;
  } & Omit<ComponentProps<typeof Button>, "label" | "icon" | "size" | "children">;

  let { time, label, isShimmering = false, class: classes = "", ...props }: Props = $props();

  // Ten units to a pixel: a browser measures a circle of a few units only roughly, which left the
  // ring open at the top while full, and a sliver of it once empty.
  const UNITS = 10;
  const SIZE = 14;
  const STROKE = 2;
  const CIRCLE = {
    cx: (SIZE * UNITS) / 2,
    cy: (SIZE * UNITS) / 2,
    r: ((SIZE - STROKE) * UNITS) / 2
  };

  let steps = $derived(Math.max(1, Math.round(time.durationMs / 1000)));
</script>

<Button size="small" class={merge("shrink-0 gap-1.5 pr-3 pl-2", classes)} {...props}>
  <svg
    viewBox="0 0 {SIZE * UNITS} {SIZE * UNITS}"
    stroke-width={STROKE * UNITS}
    class="h-3.5 w-3.5 shrink-0 -rotate-90 fill-none stroke-current"
    aria-hidden="true"
    data-time-left
  >
    <circle {...CIRCLE} class="opacity-20" />
    <!-- Drawn anew each time the time starts whole, as its animation starts only once. -->
    {#key time.start_count}
      <circle
        {...CIRCLE}
        pathLength="1"
        stroke-dasharray="1 1"
        class="time-left"
        style:--time-left-duration="{time.durationMs}ms"
        style:--time-left-steps={steps}
        style:animation-play-state={time.is_waiting ? "paused" : "running"}
      />
    {/key}
  </svg>
  <span class:tg-button-label-shimmer={isShimmering}>{label}</span>
</Button>

<style>
  .time-left {
    animation: time-left-empties var(--time-left-duration) linear forwards;
  }

  /* From the top, clockwise, as a clock's hand sweeps the time away. */
  @keyframes time-left-empties {
    from {
      stroke-dashoffset: 0;
    }

    to {
      stroke-dashoffset: -1;
    }
  }

  /* A step a second rather than a sweep. */
  @media (prefers-reduced-motion: reduce) {
    .time-left {
      animation-timing-function: steps(var(--time-left-steps), end);
    }
  }
</style>
