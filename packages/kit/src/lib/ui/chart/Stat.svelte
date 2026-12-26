<script lang="ts">
  import { untrack } from "svelte";
  import type { Snippet } from "svelte";
  import SkeletonText from "../skeleton/Text.svelte";
  import RollingNumber from "../text/RollingNumber.svelte";
  import { detectBucketCalendar, detectBucketInterval, formatFrameDate } from "./buckets.js";
  import type { ChartMotion } from "./chart.d.ts";
  import { getChartGroup, resolveChartSyncKey } from "./group.svelte.js";
  import ChartLabel from "./Label.svelte";
  import { isPointPending } from "./progress.js";
  import { getSyncTimeline, joinSyncTimeline } from "./sync.svelte.js";
  import { findReadingAt } from "./timeseries.js";
  import { addUnits } from "./units.js";

  type Props = {
    /** Rolls the value's digits as it changes; `off` shows each value at once. */
    motion?: ChartMotion;
    value: number | null;
    /**
     * What the value is of, such as the project it counts: a value of the same thing rolls to its
     * new digits, while one under a new key is of something else and shows at once.
     */
    key?: string;
    isLoading?: boolean;
    units?: string;
    label?: string;
    /** A short line under the label, as text or as markup of the app's own on the same one line. */
    caption?: string | Snippet;
    change?: number;
    changeLabel?: string;
    previousValue?: number;
    /**
     * The value's time series. Inside a Card (or with a syncKey) the chart then shows the bucket
     * under the shared cursor, dated on a line under the value, and `value` again once the cursor
     * leaves.
     */
    data?: { x: Date; y: number | null }[];
    syncKey?: string | false;
    timezone?: string;
    /** The first bucket still filling. A value that includes it reads "so far". */
    incompleteFrom?: Date;
    pendingRanges?: { start: Date; end: Date }[];
  };

  let {
    motion = "smooth",
    value = 0,
    key = "",
    isLoading = false,
    units = "",
    label = "",
    caption = "",
    change,
    changeLabel = "",
    previousValue,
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
    isPointPending({ at: cursor_reading?.x, incompleteFrom, pendingRanges })
  );
  // The line under the value names the hovered bucket, so a stat that follows a cursor keeps it
  // even when empty: the value and the stat's height then never move as the cursor comes and goes.
  let is_following_cursor = $derived(Boolean(sync_key && data.length));
  let footnote = $derived(
    [cursor_caption, is_shown_incomplete && !isLoading && shown_value !== null ? "so far" : ""]
      .filter(Boolean)
      .join(" · ")
  );

  let formatted_value = $derived(addUnits(shown_value, units, { exact: true })?.formatted ?? "");
  // Only the range's value rolls. The cursor's buckets, and the range again as it leaves, are each
  // of something else, so they show at once, as the first value does.
  let is_rolling = $derived(motion !== "off" && !cursor_reading);

  // The change compares the range against the previous one, so it has nothing to say about a bucket.
  let computed_change = $derived.by(() => {
    if (cursor_reading) return undefined;
    if (typeof change === "number") return change;
    if (typeof value === "number" && typeof previousValue === "number" && previousValue !== 0) {
      return ((value - previousValue) / previousValue) * 100;
    }

    return undefined;
  });

  let is_positive = $derived(computed_change !== undefined && computed_change >= 0);
  let is_negative = $derived(computed_change !== undefined && computed_change < 0);
  let formatted_change = $derived.by(() => {
    if (computed_change === undefined) return "";

    const abs = Math.abs(computed_change);

    if (abs >= 100) return `${Math.round(abs)}%`;
    if (abs >= 10) return `${abs.toFixed(1)}%`;

    return `${abs.toFixed(1)}%`;
  });
</script>

<div class="flex min-w-0 flex-1 flex-col">
  <div class="stat-body flex flex-col p-4">
    {#if label || caption}
      <ChartLabel class="stat-label" {label} {caption} />
    {/if}

    <div class="stat-value-row mt-1 flex items-baseline gap-x-2 gap-y-1" aria-busy={isLoading}>
      {#if isLoading}
        <SkeletonText class="tg-stat-skeleton h-8 w-24 max-w-full" />
        <span class="sr-only">Loading {label || "value"}</span>
      {:else}
        <code class="stat-value font-mono text-2xl font-bold text-gray-1000">
          {#if is_rolling}
            {#key key}
              <RollingNumber value={formatted_value} />
            {/key}
          {:else}
            {formatted_value}
          {/if}
        </code>

        {#if computed_change !== undefined}
          <span
            class="space-x-0.5 inline-flex items-center rounded-full px-1.5 py-0.5 text-xs font-medium"
            class:bg-green-100={is_positive}
            class:text-green-800={is_positive}
            class:bg-red-100={is_negative}
            class:text-red-800={is_negative}
          >
            {#if is_positive}
              <svg class="h-3 w-3" viewBox="0 0 20 20" fill="currentColor">
                <path
                  fill-rule="evenodd"
                  d="M10 17a.75.75 0 01-.75-.75V5.612L5.29 9.77a.75.75 0 01-1.08-1.04l5.25-5.5a.75.75 0 011.08 0l5.25 5.5a.75.75 0 11-1.08 1.04l-3.96-4.158V16.25A.75.75 0 0110 17z"
                  clip-rule="evenodd"
                />
              </svg>
            {:else}
              <svg class="h-3 w-3" viewBox="0 0 20 20" fill="currentColor">
                <path
                  fill-rule="evenodd"
                  d="M10 3a.75.75 0 01.75.75v10.638l3.96-4.158a.75.75 0 111.08 1.04l-5.25 5.5a.75.75 0 01-1.08 0l-5.25-5.5a.75.75 0 111.08-1.04l3.96 4.158V3.75A.75.75 0 0110 3z"
                  clip-rule="evenodd"
                />
              </svg>
            {/if}
            <span>{formatted_change}</span>
          </span>
        {/if}
      {/if}
    </div>

    {#if footnote || is_following_cursor}
      <p class="mt-0.5 min-h-4 truncate text-xs text-gray-700">{footnote}</p>
    {/if}
    {#if changeLabel}
      <p class="mt-0.5 text-xs text-gray-900">{changeLabel}</p>
    {/if}
  </div>
</div>

<style>
  /* `tg-stat` is the container a ChartStatGroup gives each of its stats, so a stat on its own
     never matches. Below 10.5rem the value and its change badge no longer fit side by side, so a
     compact stat shrinks and puts the badge on its own line. */
  @container tg-stat (width < 10.5rem) {
    .stat-body {
      padding: 0.75rem;
    }
    .stat-body :global(.stat-label > *) {
      font-size: 0.75rem;
      line-height: 1rem;
    }
    .stat-value-row {
      flex-wrap: wrap;
    }
    .stat-value {
      flex-basis: 100%;
      font-size: 1.125rem;
      line-height: 1.75rem;
    }
    .stat-body :global(.tg-stat-skeleton) {
      height: 1.75rem;
    }
  }
</style>
