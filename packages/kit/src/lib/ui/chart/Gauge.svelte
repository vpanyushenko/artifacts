<script lang="ts">
  import { getColor } from "#lib/utils/colors.js";
  import { untrack } from "svelte";
  import { detectBucketCalendar, detectBucketInterval, formatFrameDate } from "./buckets.js";
  import type { ChartMotion } from "./chart.d.ts";
  import { getChartGroup, resolveChartSyncKey } from "./group.svelte.js";
  import ChartLabel from "./Label.svelte";
  import { createChartSpring } from "./motion.svelte.js";
  import { isPointPending } from "./progress.js";
  import { getSyncTimeline, joinSyncTimeline } from "./sync.svelte.js";
  import { findReadingAt } from "./timeseries.js";
  import { addUnits } from "./units.js";

  type Props = {
    motion?: ChartMotion;
    value?: number;
    max?: number;
    segments?: number;
    units?: string;
    label?: string;
    caption?: string;
    valueCaption?: string;
    color?: string;
    thresholds?: { value: number; color: string }[];
    size?: number;
    /**
     * The value's time series. Inside a Card (or with a syncKey) the chart then shows the bucket
     * under the shared cursor, dated on a line under the ring, and `value` again once the cursor
     * leaves.
     */
    data?: { x: Date; y: number | null }[];
    syncKey?: string | false;
    timezone?: string;
    /** The first bucket still filling. A value that includes it reads "so far" in the ring. */
    incompleteFrom?: Date;
    pendingRanges?: { start: Date; end: Date }[];
  };

  let {
    motion = "smooth",
    value = 0,
    max = 100,
    segments = 60,
    units = "",
    label = "",
    caption = "",
    valueCaption = "",
    color = "blue",
    thresholds = [],
    size = 200,
    data = [],
    syncKey,
    timezone = "local",
    incompleteFrom,
    pendingRanges
  }: Props = $props();

  const card_group = getChartGroup();
  let sync_key = $derived(resolveChartSyncKey(syncKey, card_group));
  let rows = $derived([...data].sort((a, b) => a.x.getTime() - b.x.getTime()));
  let cursor_time = $state<Date | null>(null);

  $effect(() => {
    const key = sync_key;

    if (!key || !data.length) return;

    return joinSyncTimeline(key);
  });

  // Follows the cursor only while one is showing: the timeline keeps its last time after the
  // pointer leaves, and the chart then returns to its range value.
  $effect(() => {
    const timeline = sync_key && data.length ? getSyncTimeline(sync_key) : null;
    const time = timeline?.active ? timeline.time : null;

    untrack(() => {
      cursor_time = time;
    });
  });

  // A bucket without a value still answers for its time: it shows as missing, not as the range.
  let cursor_reading = $derived(cursor_time ? findReadingAt(rows, cursor_time) : null);
  let cursor_caption = $derived.by(() => {
    if (!cursor_reading) return "";

    const times = rows.map((row) => row.x);
    const interval = detectBucketInterval(times);

    return formatFrameDate(
      cursor_reading.x,
      interval,
      timezone,
      detectBucketCalendar(times, interval)
    );
  });

  let shown_value = $derived(cursor_reading ? cursor_reading.y : value);
  let is_shown_incomplete = $derived(
    shown_value !== null && isPointPending({ at: cursor_reading?.x, incompleteFrom, pendingRanges })
  );
  // A gauge that follows a cursor keeps its caption lines even when empty, so neither the ring nor
  // the value inside it moves as the cursor comes and goes.
  let is_following_cursor = $derived(Boolean(sync_key && data.length));

  // Geometry is computed once in viewBox units and scaled by CSS, so the ring keeps its proportions
  // at any rendered width. The readout is sized in cqw against the same box for the same reason.
  const VIEW_BOX = 200;
  const gap = 3;
  const outer_radius = VIEW_BOX / 2 - 4;
  const inner_radius = outer_radius - 14;
  const cx = VIEW_BOX / 2;
  const cy = VIEW_BOX / 2;
  const total_angle = Math.PI * 2;
  const start_angle = -Math.PI / 2;

  const reading = createChartSpring(
    () => shown_value ?? 0,
    () => motion
  );
  let display_value = $derived.by(() => {
    if (shown_value === null) return null;

    return Number.isInteger(shown_value) ? Math.round(reading.current) : reading.current;
  });

  // The readout is monospace, so its width follows its character count. A value too long for 70% of
  // the box shrinks to that width, keeping clear of the ring's hole (about 81% wide at letter height).
  // It is sized from the value being shown, not the animating one, so it holds still while counting.
  const READOUT_FONT_CQW = 15;
  const READOUT_MAX_WIDTH_CQW = 70;
  const MONOSPACE_ADVANCE_EM = 0.6;
  let readout_length = $derived(
    addUnits(shown_value, units, { exact: true })?.formatted?.length ?? 1
  );
  let readout_font_cqw = $derived(
    Math.min(
      READOUT_FONT_CQW,
      READOUT_MAX_WIDTH_CQW / (Math.max(1, readout_length) * MONOSPACE_ADVANCE_EM)
    )
  );

  let pct = $derived(Math.min(1, Math.max(0, reading.current / max)));
  let filled_segments = $derived(Math.round(pct * segments));

  let active_color = $derived.by(() => {
    if (thresholds.length === 0) return color;

    const sorted = [...thresholds].sort((a, b) => a.value - b.value);
    let c = color;

    for (const t of sorted) {
      if (shown_value !== null && shown_value >= t.value) c = t.color;
    }

    return c;
  });

  function getSegmentPath(index: number) {
    const seg_angle = (total_angle - gap * (Math.PI / 180) * segments) / segments;
    const gap_angle = gap * (Math.PI / 180);
    const a1 = start_angle + index * (seg_angle + gap_angle);
    const a2 = a1 + seg_angle;

    const x1_outer = cx + outer_radius * Math.cos(a1);
    const y1_outer = cy + outer_radius * Math.sin(a1);
    const x2_outer = cx + outer_radius * Math.cos(a2);
    const y2_outer = cy + outer_radius * Math.sin(a2);
    const x1_inner = cx + inner_radius * Math.cos(a2);
    const y1_inner = cy + inner_radius * Math.sin(a2);
    const x2_inner = cx + inner_radius * Math.cos(a1);
    const y2_inner = cy + inner_radius * Math.sin(a1);

    const large_arc = seg_angle > Math.PI ? 1 : 0;

    return [
      `M ${x1_outer} ${y1_outer}`,
      `A ${outer_radius} ${outer_radius} 0 ${large_arc} 1 ${x2_outer} ${y2_outer}`,
      `L ${x1_inner} ${y1_inner}`,
      `A ${inner_radius} ${inner_radius} 0 ${large_arc} 0 ${x2_inner} ${y2_inner}`,
      `Z`
    ].join(" ");
  }

  function getSegmentColor(index: number) {
    if (index >= filled_segments) return "var(--color-gray-200)";

    if (thresholds.length === 0) {
      return `var(--color-${getColor(active_color, 0)}-500)`;
    }

    const seg_pct = (index + 1) / segments;
    const seg_value = seg_pct * max;
    const sorted = [...thresholds].sort((a, b) => a.value - b.value);
    let c = color;

    for (const t of sorted) {
      if (seg_value >= t.value) c = t.color;
    }

    return `var(--color-${getColor(c, 0)}-500)`;
  }
</script>

<div class="flex w-full flex-col items-center">
  {#if label || caption}
    <ChartLabel class="mb-3 self-stretch" {label} {caption} />
  {/if}
  <div class="relative w-full" style="max-width: {size}px; container-type: inline-size;">
    <svg
      class="block h-auto w-full"
      width={VIEW_BOX}
      height={VIEW_BOX}
      viewBox="0 0 {VIEW_BOX} {VIEW_BOX}"
    >
      {#each Array(segments) as _, i (i)}
        <path d={getSegmentPath(i)} fill={getSegmentColor(i)} />
      {/each}
    </svg>

    <div class="absolute inset-0 flex flex-col items-center justify-center">
      <code
        class="font-mono font-bold text-gray-1000"
        style="font-size: {readout_font_cqw}cqw; line-height: 18cqw;"
      >
        {addUnits(display_value, units, { exact: true })?.formatted}
      </code>
      {#if valueCaption || is_shown_incomplete || is_following_cursor}
        <!-- 70% keeps the line inside the ring: the arc's inner chord at the label's lowest extent
             is 77% of the box, and text past that crosses the stroke. -->
        <p
          class="truncate text-gray-700"
          style="font-size: 7cqw; line-height: 10cqw; min-height: 10cqw; max-width: 70%;"
        >
          {[valueCaption, is_shown_incomplete ? "so far" : ""].filter(Boolean).join(" ")}
        </p>
      {/if}
    </div>
  </div>
  {#if is_following_cursor}
    <p class="mt-2 min-h-4 max-w-full truncate text-xs text-gray-700">{cursor_caption}</p>
  {/if}
</div>
