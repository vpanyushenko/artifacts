<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import { getAnnotationBucketIndices } from "./annotations.js";
  import {
    bucketTooltipFormat,
    detectBucketCalendar,
    detectBucketInterval,
    formatBucket
  } from "./buckets.js";
  import type { ChartAnnotationItem, ChartMotion } from "./chart.d.ts";
  import { createChartSpring } from "./motion.svelte.js";
  import PlaybackControl from "./PlaybackControl.svelte";
  import {
    getSyncTimeline,
    releaseSyncPlayback,
    setSyncCursor,
    setSyncPlayback,
    setSyncPlaybackRate
  } from "./sync.svelte.js";

  type Props = {
    motion?: ChartMotion;
    timestampIndex?: number;
    isPlaying?: boolean;
    playbackRate?: number;
    uniqueTimestamps?: string[];
    annotations?: ChartAnnotationItem<Date | string>[];
    syncKey?: string;
    maxVisibleFrames?: number;
    timezone?: string;
  };

  let {
    motion = "smooth",
    timestampIndex = $bindable(0),
    isPlaying = $bindable(false),
    playbackRate = $bindable(1),
    uniqueTimestamps = [],
    annotations = [],
    syncKey,
    maxVisibleFrames = 30,
    // Matches the chart families' own default. Day and month frames ignore it either way:
    // Day and month frames are named in the calendar they were cut in, whatever this says.
    timezone = "local"
  }: Props = $props();

  const component_id = $props.id();
  const instance_id = `time-controls-${component_id}`;
  let is_pointer_scrubbing = $state(false);
  let is_pointer_inside = $state(false);
  let pointer_window_start: number | null = $state(null);

  let frame_count = $derived(uniqueTimestamps.length);
  let has_frames = $derived(frame_count > 0);
  let safe_index = $derived(
    has_frames ? Math.min(Math.max(timestampIndex, 0), frame_count - 1) : 0
  );
  let visible_count = $derived(Math.max(1, Math.min(maxVisibleFrames, frame_count)));
  let centered_window_start = $derived.by(() => {
    if (frame_count <= visible_count) return 0;

    const centered = safe_index - Math.floor(visible_count / 2);

    return Math.min(Math.max(centered, 0), frame_count - visible_count);
  });
  let window_start = $derived(pointer_window_start ?? centered_window_start);
  let visible_frames = $derived(uniqueTimestamps.slice(window_start, window_start + visible_count));
  let timestamp_signature = $derived(uniqueTimestamps.join("\u0000"));
  let annotated_indices = $derived.by(
    () =>
      new Set(
        annotations.flatMap((annotation) =>
          getAnnotationBucketIndices(annotation, uniqueTimestamps)
        )
      )
  );
  let frame_dates = $derived(uniqueTimestamps.map((one) => new Date(one)));

  /**
   * A frame names the PERIOD it covers, not the instant it starts at. A month frame reads "March
   * 2026", not "Mar 1" — and never "Feb 28", which is what a UTC bucket start rendered in a
   * behind-UTC zone produced. `formatBucket` owns that rule for every chart that draws buckets.
   */
  let interval = $derived(detectBucketInterval(frame_dates));
  let calendar = $derived(detectBucketCalendar(frame_dates, interval));

  function labelFor(index: number, tokens: string) {
    const date = frame_dates[index];

    if (!date) return "—";
    if (!interval) {
      return date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric"
      });
    }

    return formatBucket(date, interval, tokens, timezone, calendar);
  }

  let current_label = $derived(
    has_frames ? labelFor(safe_index, bucketTooltipFormat(interval ?? "minute")) : "No snapshots"
  );
  let accessible_value = $derived(
    has_frames ? `${current_label}, frame ${safe_index + 1} of ${frame_count}` : current_label
  );

  const cursor = createChartSpring(
    () => safe_index - window_start,
    () => motion,
    { reset: () => `${timestamp_signature}:${window_start}` }
  );

  let previous_cursor_sync_key: string | undefined;
  let previous_bound_index = timestampIndex;
  let previous_timestamp_signature = "";
  let previous_timeline_time: number | null | undefined;

  let previous_playback_sync_key: string | undefined;
  let previous_bound_playing = isPlaying;
  let previous_timeline_playing: boolean | undefined;

  let previous_rate_sync_key: string | undefined;
  let previous_bound_rate = playbackRate;
  let previous_timeline_rate: number | undefined;

  function findNearestFrameIndex(target_time: number) {
    let nearest_index = 0;
    let nearest_distance = Infinity;

    for (let index = 0; index < uniqueTimestamps.length; index++) {
      const distance = Math.abs(new Date(uniqueTimestamps[index]).getTime() - target_time);

      if (distance < nearest_distance) {
        nearest_index = index;
        nearest_distance = distance;
      }
    }

    return nearest_index;
  }

  // The shared timeline is canonical when it changes. A bound index change with an otherwise stable
  // timeline is a programmatic selection and is published just like keyboard or pointer input.
  $effect(() => {
    const next_sync_key = syncKey;
    const next_signature = timestamp_signature;
    const next_bound_index = safe_index;
    const key_changed = next_sync_key !== previous_cursor_sync_key;
    const data_changed = next_signature !== previous_timestamp_signature;

    if (!next_sync_key || !has_frames) {
      previous_cursor_sync_key = next_sync_key;
      previous_bound_index = next_bound_index;
      previous_timestamp_signature = next_signature;
      previous_timeline_time = undefined;

      if (timestampIndex !== next_bound_index) untrack(() => (timestampIndex = next_bound_index));

      return;
    }

    const timeline = getSyncTimeline(next_sync_key);
    const next_timeline_time = timeline.time?.getTime() ?? null;
    const timeline_changed = next_timeline_time !== previous_timeline_time;
    const bound_changed = next_bound_index !== previous_bound_index;

    if (timeline.time && (key_changed || data_changed || timeline_changed)) {
      const nearest_index = findNearestFrameIndex(next_timeline_time ?? 0);

      previous_cursor_sync_key = next_sync_key;
      previous_bound_index = nearest_index;
      previous_timestamp_signature = next_signature;
      previous_timeline_time = next_timeline_time;

      if (timestampIndex !== nearest_index) untrack(() => (timestampIndex = nearest_index));

      return;
    }

    if (!timeline.time) {
      const selected_time = new Date(uniqueTimestamps[next_bound_index]);

      previous_cursor_sync_key = next_sync_key;
      previous_bound_index = next_bound_index;
      previous_timestamp_signature = next_signature;
      previous_timeline_time = selected_time.getTime();

      // Seeds the frame without showing it: an active cursor here would light up every chart on
      // the key with a readout nobody asked for, the moment the first radial mounted.
      untrack(() => {
        setSyncCursor(next_sync_key, instance_id, selected_time, {
          source: "programmatic",
          pausePlayback: false,
          active: false
        });
      });

      return;
    }

    if (bound_changed) {
      const selected_time = new Date(uniqueTimestamps[next_bound_index]);

      previous_timeline_time = selected_time.getTime();
      untrack(() => {
        setSyncCursor(next_sync_key, instance_id, selected_time, {
          source: "programmatic",
          pausePlayback: true,
          active: true
        });
      });
    }

    previous_cursor_sync_key = next_sync_key;
    previous_bound_index = next_bound_index;
    previous_timestamp_signature = next_signature;
    previous_timeline_time ??= next_timeline_time;
  });

  // Keep the bindable playback state and shared ownership in sync without allowing reflected
  // timeline changes to be mistaken for new consumer commands.
  $effect(() => {
    const next_sync_key = syncKey;
    const next_bound_playing = isPlaying;

    if (!next_sync_key) {
      previous_playback_sync_key = undefined;
      previous_bound_playing = next_bound_playing;
      previous_timeline_playing = undefined;
      return;
    }

    const timeline = getSyncTimeline(next_sync_key);
    const key_changed = next_sync_key !== previous_playback_sync_key;
    const bound_changed = next_bound_playing !== previous_bound_playing;
    const timeline_changed = timeline.isPlaying !== previous_timeline_playing;
    const should_claim_initial_playback =
      key_changed && next_bound_playing && !timeline.isPlaying && !timeline.playbackOwner;

    let resolved_playing = timeline.isPlaying;

    if ((bound_changed && !timeline_changed) || should_claim_initial_playback) {
      resolved_playing = next_bound_playing;
      untrack(() => setSyncPlayback(next_sync_key, instance_id, next_bound_playing));
    } else if (timeline_changed || key_changed) {
      if (isPlaying !== timeline.isPlaying) untrack(() => (isPlaying = timeline.isPlaying));
    }

    previous_playback_sync_key = next_sync_key;
    previous_bound_playing = resolved_playing;
    previous_timeline_playing = resolved_playing;
  });

  $effect(() => {
    const next_sync_key = syncKey;
    const next_bound_rate = Math.max(0.25, playbackRate);

    if (!next_sync_key) {
      previous_rate_sync_key = undefined;
      previous_bound_rate = next_bound_rate;
      previous_timeline_rate = undefined;

      if (playbackRate !== next_bound_rate) untrack(() => (playbackRate = next_bound_rate));

      return;
    }

    const timeline = getSyncTimeline(next_sync_key);
    const key_changed = next_sync_key !== previous_rate_sync_key;
    const bound_changed = next_bound_rate !== previous_bound_rate;
    const timeline_changed = timeline.playbackRate !== previous_timeline_rate;
    const should_set_initial_rate =
      key_changed &&
      next_bound_rate !== 1 &&
      timeline.playbackRate === 1 &&
      !timeline.playbackOwner;

    let resolved_rate = timeline.playbackRate;

    if ((bound_changed && !timeline_changed) || should_set_initial_rate) {
      resolved_rate = next_bound_rate;
      untrack(() => setSyncPlaybackRate(next_sync_key, next_bound_rate));
    } else if (timeline_changed || key_changed) {
      if (playbackRate !== timeline.playbackRate) {
        untrack(() => (playbackRate = timeline.playbackRate));
      }
    }

    previous_rate_sync_key = next_sync_key;
    previous_bound_rate = resolved_rate;
    previous_timeline_rate = resolved_rate;
  });

  $effect(() => {
    const timeline = syncKey ? getSyncTimeline(syncKey) : null;
    const owns_playback = syncKey ? timeline?.playbackOwner === instance_id : true;
    const playing = syncKey ? timeline?.isPlaying === true : isPlaying;
    const rate = syncKey ? (timeline?.playbackRate ?? playbackRate) : playbackRate;

    if (!playing || !owns_playback || frame_count < 2) return;

    const timer = window.setInterval(
      () => {
        const next_index = (safe_index + 1) % frame_count;

        timestampIndex = next_index;

        if (syncKey) {
          setSyncCursor(syncKey, instance_id, new Date(uniqueTimestamps[next_index]), {
            source: "playback",
            pausePlayback: false,
            active: true
          });
        }
      },
      900 / Math.max(0.25, rate)
    );

    return () => window.clearInterval(timer);
  });

  function selectFrame(next_index: number) {
    if (!has_frames) return;

    timestampIndex = Math.min(Math.max(next_index, 0), frame_count - 1);
    isPlaying = false;

    if (syncKey) {
      setSyncPlayback(syncKey, instance_id, false);
      setSyncCursor(syncKey, instance_id, new Date(uniqueTimestamps[timestampIndex]), {
        source: "scrub",
        pausePlayback: true,
        active: true
      });
    }
  }

  function updatePlayback(next_is_playing: boolean) {
    isPlaying = next_is_playing;

    if (syncKey) setSyncPlayback(syncKey, instance_id, next_is_playing);
  }

  function updatePlaybackRate(next_rate: number) {
    playbackRate = next_rate;

    if (syncKey) setSyncPlaybackRate(syncKey, next_rate);
  }

  function handleKeydown(event: KeyboardEvent) {
    const next_index = {
      ArrowLeft: safe_index - 1,
      ArrowDown: safe_index - 1,
      ArrowRight: safe_index + 1,
      ArrowUp: safe_index + 1,
      PageDown: safe_index - 7,
      PageUp: safe_index + 7,
      Home: 0,
      End: frame_count - 1
    }[event.key];

    if (next_index === undefined) return;

    event.preventDefault();
    selectFrame(next_index);
  }

  function selectFrameFromPointer(event: PointerEvent & { currentTarget: HTMLDivElement }) {
    if (!has_frames || visible_frames.length === 0) return;

    const bounds = event.currentTarget.getBoundingClientRect();
    const ratio = Math.min(Math.max((event.clientX - bounds.left) / bounds.width, 0), 1);
    const visible_index = Math.round(ratio * (visible_frames.length - 1));

    selectFrame(window_start + visible_index);
  }

  function handlePointerDown(event: PointerEvent & { currentTarget: HTMLDivElement }) {
    if (!has_frames || !event.isPrimary || event.button !== 0) return;

    event.preventDefault();
    pointer_window_start ??= centered_window_start;
    event.currentTarget.focus();
    event.currentTarget.setPointerCapture(event.pointerId);
    is_pointer_scrubbing = true;
    selectFrameFromPointer(event);
  }

  function handlePointerMove(event: PointerEvent & { currentTarget: HTMLDivElement }) {
    if (is_pointer_scrubbing) {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) selectFrameFromPointer(event);

      return;
    }

    if (event.pointerType === "mouse" && event.buttons === 0) selectFrameFromPointer(event);
  }

  function handlePointerEnter() {
    is_pointer_inside = true;
    pointer_window_start ??= centered_window_start;
  }

  function handlePointerLeave() {
    is_pointer_inside = false;

    if (!is_pointer_scrubbing) pointer_window_start = null;
  }

  function finishPointerScrub(event: PointerEvent & { currentTarget: HTMLDivElement }) {
    if (!is_pointer_scrubbing) return;

    is_pointer_scrubbing = false;

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    if (!is_pointer_inside) pointer_window_start = null;
  }

  const ENDPOINT_TOKENS = {
    month: "LLL yyyy",
    week: "LLL d",
    day: "LLL d",
    hour: "LLL d, h a",
    minute: "LLL d, h:mm a"
  };

  function formatEndpoint(visible_index: number) {
    const frame_index = window_start + visible_index;

    if (frame_index < 0 || frame_index >= frame_dates.length) return "—";

    return labelFor(frame_index, ENDPOINT_TOKENS[interval ?? "minute"]);
  }

  onDestroy(() => {
    if (syncKey) releaseSyncPlayback(syncKey, instance_id);
  });
</script>

<div data-time-frame-strip class="space-y-2">
  <div class="flex min-w-0 items-center justify-between gap-3">
    <div class="min-w-0">
      <p class="truncate text-sm font-semibold text-gray-1000">
        {current_label}
      </p>
    </div>

    <PlaybackControl
      bind:isPlaying
      bind:playbackRate
      isDisabled={!has_frames}
      onplayingchange={updatePlayback}
      onratechange={updatePlaybackRate}
    />
  </div>

  <div
    role="slider"
    aria-label="Select time frame"
    aria-valuemin={has_frames ? 1 : 0}
    aria-valuemax={frame_count}
    aria-valuenow={has_frames ? safe_index + 1 : 0}
    aria-valuetext={accessible_value}
    aria-disabled={!has_frames}
    tabindex={has_frames ? 0 : -1}
    class={[
      "relative grid h-9 w-full touch-none items-stretch gap-0.5 rounded-md bg-gray-100 p-1.5 ring-1 ring-gray-400 outline-hidden ring-inset focus-visible:ring-focus focus-visible:ring-primary",
      is_pointer_scrubbing ? "cursor-grabbing" : "cursor-ew-resize"
    ]}
    style:grid-template-columns="repeat({visible_frames.length || 1}, minmax(0, 1fr))"
    onkeydown={handleKeydown}
    onpointerenter={handlePointerEnter}
    onpointerleave={handlePointerLeave}
    onpointerdown={handlePointerDown}
    onpointermove={handlePointerMove}
    onpointerup={finishPointerScrub}
    onpointercancel={finishPointerScrub}
    onlostpointercapture={finishPointerScrub}
  >
    {#if has_frames}
      <span
        aria-hidden="true"
        class="pointer-events-none absolute inset-y-1.5 z-10 rounded-[2px] bg-primary"
        style:left={`calc(6px + (100% - 10px) * ${Math.max(0, Math.min(visible_count - 1, cursor.current)) / visible_count})`}
        style:width={`calc((100% - 10px) / ${visible_count} - 2px)`}
        data-time-cursor
      ></span>
    {/if}
    {#each visible_frames as _, visible_index (window_start + visible_index)}
      {const frame_index = $derived(window_start + visible_index)}
      <span
        aria-hidden="true"
        class={[
          "min-w-0 rounded-[2px] transition-[background-color,box-shadow,transform] duration-150",
          annotated_indices.has(frame_index) ? "bg-error" : "bg-gray-500"
        ]}
      ></span>
    {/each}
  </div>

  <div class="flex items-center justify-between gap-3 text-[11px] text-gray-600">
    <span>{formatEndpoint(0)}</span>
    {#if frame_count > visible_count}
      <span>{visible_count}-frame window</span>
    {/if}
    <span>{formatEndpoint(visible_frames.length - 1)}</span>
  </div>
</div>
