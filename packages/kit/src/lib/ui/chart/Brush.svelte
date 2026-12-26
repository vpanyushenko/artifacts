<script lang="ts">
  import { FILL_COLORS, FILL_COLORS_LIGHT, getColor, STROKE_COLORS } from "#lib/utils/colors.js";
  import { claimOverlayEscape, registerOverlay } from "#lib/utils/overlay-stack.js";
  import { scaleLinear, scaleTime } from "d3-scale";
  import {
    area,
    curveLinear,
    curveMonotoneX,
    curveStep,
    line,
    stack,
    stackOffsetDiverging
  } from "d3-shape";
  import type { Area, Line, Series, SeriesPoint } from "d3-shape";
  import { DateTime } from "luxon";
  import { buildUptimeBrushBuckets } from "./brushUptime.js";
  import {
    bucketCenterFor,
    bucketEndFor,
    detectBucketCalendar,
    floorToBucket,
    resolveBucketInterval,
    snapSelectionToBuckets
  } from "./buckets.js";
  import { normalizeRows } from "./channels.js";
  import type { Channel } from "./channels.js";
  import type { ChartBrushUptimeBand, ChartBucketInterval, ChartCurve } from "./chart.d.ts";
  import { group, TIME_ROW_DOWNSAMPLE_THRESHOLD, toTimeRows } from "./math.js";

  type Props = {
    data?: any[];
    x?: Channel;
    y?: Channel;
    z?: Channel;
    colors?: { label: string; color: string }[];
    lineColors?: { label: string; color: string }[];
    barColors?: { label: string; color: string }[];
    scatterColors?: { label: string; color: string }[];
    uptimeBands?: ChartBrushUptimeBand[];
    curve?: ChartCurve;
    stackData?: boolean;
    showFullRange?: boolean;
    startAt?: Date;
    endAt?: Date;
    xMin?: Date;
    xMax?: Date;
    bucketInterval?: ChartBucketInterval | null;
    snapTo?: ChartBucketInterval | null;
    onselect?: (start: Date | undefined, end: Date | undefined) => void;
  };

  let {
    data = [],
    x,
    y,
    z,
    colors = [],
    lineColors,
    barColors,
    scatterColors,
    uptimeBands = [],
    curve = "smooth",
    stackData = true,
    showFullRange = false,
    startAt = $bindable(),
    endAt = $bindable(),
    xMin,
    xMax,
    snapTo,
    bucketInterval,
    onselect
  }: Props = $props();

  const component_id = $props.id();
  const clip_id = `brush-clip-${component_id}`;
  const PADDING = { top: 2, right: 14, bottom: 2, left: 14 };

  let container = $state<HTMLDivElement>();
  let container_width = $state(0);
  let uptime_bands = $derived(
    uptimeBands
      .map((band) => ({ ...band, buckets: buildUptimeBrushBuckets(band) }))
      .filter((band) => band.buckets.length)
  );
  let container_height = $derived(48 + (uptime_bands.length ? 4 + uptime_bands.length * 8 : 0));
  type Gesture = {
    mode: "start" | "end" | "pan" | "new";
    pointer: number;
    origin: number;
    start: number;
    end: number;
  };
  let gesture = $state<Gesture | null>(null);
  let draft = $state<{ start: number; end: number } | null>(null);

  // A drag leaves focus where it was, often outside an enclosing popover, so it registers as the
  // topmost Escape owner: Escape cancels the drag instead of closing the popover around it.
  const gesture_escape_owner = Symbol("brush-gesture");
  $effect(() => {
    if (!gesture) return;

    return registerOverlay(gesture_escape_owner, { getElement: () => container });
  });

  let inner_width = $derived(Math.max(0, container_width - PADDING.left - PADDING.right));
  const inner_height = 48 - PADDING.top - PADDING.bottom;

  let rows = $derived(normalizeRows({ data, x, y, z }));

  let grouped = $derived(group(rows, (d) => d.z));

  let stack_input = $derived.by(() => {
    if (!rows.length) return [];

    return toTimeRows(rows, grouped.keys());
  });

  let stacked = $derived.by(() => {
    if (!stack_input.length) return [];

    const keys = Array.from(grouped.keys());
    const numeric = stack_input.map((r) => {
      const out: { [k: string]: number } = {};

      for (const k of keys) {
        const v = r[k];

        out[k] = typeof v === "number" && Number.isFinite(v) ? v : 0;
      }

      return out;
    });

    const builder = stack()
      .keys(keys)
      .value((d, key) => d[key]);

    if (stackData) builder.offset(stackOffsetDiverging);

    return builder(numeric);
  });

  let domain_start = $derived.by(() => {
    if (xMin instanceof Date) return xMin;

    const starts = [
      stack_input[0]?.time,
      ...uptime_bands.map((band) => band.buckets[0].start)
    ].filter((time) => time instanceof Date);

    return starts.length ? new Date(Math.min(...starts.map((time) => time.getTime()))) : undefined;
  });

  let domain_end = $derived.by(() => {
    if (xMax instanceof Date) return xMax;

    const last = stack_input[stack_input.length - 1]?.time;
    const cartesian_end =
      last && (barColors?.length || bucketInterval) && bucket_interval
        ? bucketEndFor(last, bucket_interval, bucket_calendar)
        : last;

    const ends = [
      cartesian_end,
      ...uptime_bands.map((band) => band.buckets[band.buckets.length - 1].end)
    ].filter((time) => time instanceof Date);

    return ends.length ? new Date(Math.max(...ends.map((time) => time.getTime()))) : undefined;
  });

  let domain_ms = $derived(
    domain_end && domain_start ? domain_end.getTime() - domain_start.getTime() : 0
  );

  let x_scale = $derived.by(() => {
    if (!domain_start || !domain_end) {
      return scaleTime().domain([new Date(), new Date()]).range([0, inner_width]);
    }

    return scaleTime().domain([domain_start, domain_end]).range([0, inner_width]);
  });

  let y_scale = $derived.by(() => {
    let min_value = 0;
    let max_value = 0;

    if (stackData && stacked.length) {
      for (const series of stacked) {
        for (const point of series) {
          min_value = Math.min(min_value, point[0], point[1]);
          max_value = Math.max(max_value, point[0], point[1]);
        }
      }
    } else if (!stackData && stack_input.length) {
      const keys = Array.from(grouped.keys());

      for (let i = 0; i < stack_input.length; i++) {
        const row = stack_input[i];

        for (let k = 0; k < keys.length; k++) {
          const v = row[keys[k]];

          if (typeof v !== "number" || !Number.isFinite(v)) continue;

          min_value = Math.min(min_value, v);
          max_value = Math.max(max_value, v);
        }
      }
    }

    if (min_value === max_value) max_value = min_value + 1;

    return scaleLinear().domain([min_value, max_value]).range([inner_height, 0]);
  });

  let bucket_interval = $derived(
    resolveBucketInterval(
      stack_input.map((row) => row.time),
      bucketInterval,
      rows.length > TIME_ROW_DOWNSAMPLE_THRESHOLD
    )
  );
  // The calendar the rows were cut in, as the chart above reads it, so both draw the same days.
  let bucket_calendar = $derived(
    detectBucketCalendar(
      stack_input.map((row) => row.time),
      bucket_interval
    )
  );
  let curve_fn = $derived.by(() => {
    let curve_factory = curveMonotoneX;

    if (curve === "linear") curve_factory = curveLinear;
    else if (curve === "step") curve_factory = curveStep;

    return curve_factory;
  });

  function xAt(time: Date) {
    return x_scale(
      bucket_interval && (bucketInterval || barColors?.length)
        ? bucketCenterFor(time, bucket_interval, bucket_calendar)
        : time
    );
  }

  function barsFor(series: Series<{ [k: string]: number }, string>) {
    return series.flatMap((point, index) => {
      const value = stack_input[index][series.key];

      if (typeof value !== "number" || !Number.isFinite(value) || value === 0 || inner_width <= 0)
        return [];

      const time = stack_input[index].time;
      const span = bucket_interval
        ? x_scale(bucketEndFor(time, bucket_interval, bucket_calendar)) - x_scale(time)
        : inner_width / stack_input.length;

      const width = Math.max(1, span * 0.8);
      const start = stackData ? point[0] : Math.min(0, value);
      const end = stackData ? point[1] : Math.max(0, value);
      const start_y = y_scale(start);
      const end_y = y_scale(end);

      return [
        {
          index,
          x: xAt(time) - width / 2,
          y: Math.min(start_y, end_y),
          width,
          height: Math.abs(end_y - start_y)
        }
      ];
    });
  }

  function scatterPointsFor(key: string) {
    return rows.flatMap((point) =>
      point.z === key && point.y !== null
        ? [{ source: point, x: xAt(point.x), y: y_scale(point.y) }]
        : []
    );
  }

  function uptimeCellsFor(buckets: ReturnType<typeof buildUptimeBrushBuckets>) {
    // Paint the most severe cells last so subpixel buckets cannot hide an incident behind green.
    return buckets
      .flatMap((bucket) => {
        const left = Math.max(0, x_scale(bucket.start));
        const right = Math.min(inner_width, x_scale(bucket.end));

        if (right <= left) return [];

        return [
          { ...bucket, x: left, width: Math.min(inner_width - left, Math.max(1, right - left)) }
        ];
      })
      .sort(
        (left, right) => Number(right.empty) - Number(left.empty) || right.priority - left.priority
      );
  }

  let selected = $derived.by(() => {
    const lo = domain_start?.getTime() ?? 0;
    const hi = domain_end?.getTime() ?? lo;

    if (draft) return draft;

    return {
      start: Math.max(lo, Math.min(hi, startAt?.getTime() ?? lo)),
      end: Math.max(lo, Math.min(hi, endAt ? endAt.getTime() + (snap_interval ? 1 : 0) : hi))
    };
  });
  let selection_left = $derived(x_scale(new Date(selected.start)));
  let selection_right = $derived(x_scale(new Date(selected.end)));
  let selection_width = $derived(Math.max(0, selection_right - selection_left));
  let show_selection = $derived(domain_ms > 0 && (showFullRange || (startAt && endAt) || draft));
  let pan_left = $derived(handlePosition("start").left + 28);
  let pan_right = $derived(handlePosition("end").left);
  let compact_handles = $derived(
    selection_width < 40 && gesture?.mode !== "start" && gesture?.mode !== "end"
  );
  // Explicit cadence and continuous/downsampled geometry also govern selection snapping.
  let snap_times = $derived([
    ...stack_input.map((row) => row.time),
    ...uptime_bands.flatMap((band) => band.buckets.map((bucket) => bucket.start))
  ]);
  let snap_interval = $derived(
    snapTo === undefined
      ? resolveBucketInterval(
          snap_times,
          bucketInterval,
          rows.length > TIME_ROW_DOWNSAMPLE_THRESHOLD
        )
      : snapTo
  );
  let snap_calendar = $derived(detectBucketCalendar(snap_times, snap_interval));

  function generateAreaPath(series: Series<{ [k: string]: number }, string>) {
    const builder: Area<SeriesPoint<{ [k: string]: number }>> = area();

    return builder
      .defined((_, i) => Number.isFinite(stack_input[i][series.key]))
      .x((_, i) => xAt(stack_input[i].time))
      .y0((d) => (stackData ? y_scale(d[0]) : y_scale(0)))
      .y1((d) => (stackData ? y_scale(d[1]) : y_scale(d[1] - d[0])))
      .curve(curve_fn)(series);
  }

  function generateLinePath(series: Series<{ [k: string]: number }, string>) {
    const builder: Line<SeriesPoint<{ [k: string]: number }>> = line();

    return builder
      .defined((_, i) => Number.isFinite(stack_input[i][series.key]))
      .x((_, i) => xAt(stack_input[i].time))
      .y((d) => {
        if (!stackData) return y_scale(d[1] - d[0]);

        return y_scale(d.data[series.key] < 0 ? d[0] : d[1]);
      })
      .curve(curve_fn)(series);
  }

  function pointerTime(event: PointerEvent, clamp = true) {
    const left = container?.getBoundingClientRect().left ?? 0;
    const x = event.clientX - left - PADDING.left;

    return x_scale.invert(clamp ? Math.max(0, Math.min(inner_width, x)) : x).getTime();
  }

  function minimumSpan() {
    return Math.min(
      domain_ms,
      snap_interval
        ? bucketEndFor(new Date(selected.start), snap_interval, snap_calendar).getTime() -
            selected.start
        : Math.max(1, domain_ms / 1000)
    );
  }

  function begin(event: PointerEvent, mode: Gesture["mode"]) {
    if (event.button !== 0 || !container || domain_ms <= 0 || !inner_width) return;

    event.preventDefault();
    event.stopPropagation();

    const origin = pointerTime(event, mode !== "pan");

    gesture = { mode, pointer: event.pointerId, origin, ...selected };
    container.setPointerCapture(event.pointerId);
  }

  function change({
    mode,
    start,
    end,
    delta
  }: {
    mode: Gesture["mode"];
    start: number;
    end: number;
    delta: number;
  }) {
    const lo = domain_start!.getTime(),
      hi = domain_end!.getTime();

    const minimum = minimumSpan();

    if (mode === "start")
      return { start: Math.max(lo, Math.min(end - minimum, start + delta)), end };
    if (mode === "end") return { start, end: Math.min(hi, Math.max(start + minimum, end + delta)) };

    const shift = Math.max(lo - start, Math.min(hi - end, delta));

    return { start: start + shift, end: end + shift };
  }

  function move(event: PointerEvent) {
    if (!gesture || gesture.pointer !== event.pointerId) return;

    const time = pointerTime(event, gesture.mode !== "pan");

    if (
      gesture.mode === "new" &&
      !draft &&
      Math.abs(time - gesture.origin) < (domain_ms * 4) / inner_width
    )
      return;

    draft =
      gesture.mode === "new"
        ? { start: Math.min(gesture.origin, time), end: Math.max(gesture.origin, time) }
        : change({ ...gesture, delta: time - gesture.origin });
  }

  function commit(range: { start: number; end: number }) {
    const raw_start = new Date(range.start),
      raw_end = new Date(range.end - (snap_interval ? 1 : 0));

    const selection = snap_interval
      ? snapSelectionToBuckets(raw_start, raw_end, snap_interval, domain_end, snap_calendar)
      : { start: raw_start, end: raw_end };

    startAt = selection.start;
    endAt = selection.end;
    onselect?.(startAt, endAt);
  }

  function commitPan(range: { start: number; end: number }, original: Gesture) {
    if (!snap_interval) return commit(range);

    const interval = snap_interval;
    const calendar = snap_calendar;
    const start = DateTime.fromJSDate(
      floorToBucket(new Date(original.start), interval, calendar)
    ).setZone(calendar);

    const end = DateTime.fromJSDate(
      bucketEndFor(new Date(original.end - 1), interval, calendar)
    ).setZone(calendar);

    // Shift both boundaries by the same bucket count so a fractional drag cannot widen the range.
    const steps = Math.round(
      DateTime.fromMillis(range.start).setZone(calendar).diff(start, interval).as(interval)
    );

    const minimum = Math.ceil(
      DateTime.fromJSDate(domain_start!).setZone(calendar).diff(start, interval).as(interval)
    );

    const maximum = Math.floor(
      DateTime.fromJSDate(domain_end!).setZone(calendar).diff(end, interval).as(interval)
    );

    if (minimum > maximum) return;

    const shift = Math.max(minimum, Math.min(maximum, steps));

    commit({
      start: start.plus({ [interval]: shift }).toMillis(),
      end: end.plus({ [interval]: shift }).toMillis()
    });
  }

  function stop(event: PointerEvent) {
    if (!gesture || gesture.pointer !== event.pointerId) return;

    const current = gesture;
    const range = draft;

    gesture = null;
    draft = null;

    if (container?.hasPointerCapture(event.pointerId))
      container.releasePointerCapture(event.pointerId);
    if (event.type !== "pointerup") return;
    if (
      current.mode !== "new" &&
      (!range || (range.start === current.start && range.end === current.end))
    )
      return;
    if (current.mode === "new" && !range) {
      const moved = change({
        mode: "pan",
        start: current.start,
        end: current.end,
        delta: current.origin - (current.start + current.end) / 2
      });

      if (moved.start !== current.start || moved.end !== current.end) commitPan(moved, current);
    } else if (range && range.end > range.start) {
      if (current.mode === "pan") commitPan(range, current);
      else commit(range);
    }
  }

  function cancelGesture(event: KeyboardEvent) {
    if (!gesture || !claimOverlayEscape(event, gesture_escape_owner)) return;

    const pointer = gesture.pointer;

    gesture = null;
    draft = null;

    if (container?.hasPointerCapture(pointer)) container.releasePointerCapture(pointer);
  }

  function keydown(event: KeyboardEvent, mode: Gesture["mode"]) {
    if (!domain_start || !domain_end || domain_ms <= 0) return;

    const direction = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
    let delta = 0;

    if (event.key === "Home") delta = -domain_ms;
    else if (event.key === "End") delta = domain_ms;
    else if (direction && snap_interval) {
      event.preventDefault();

      const interval = snap_interval;
      const calendar = snap_calendar;
      const count = event.shiftKey ? 10 : 1;
      const shift = (time: number) => {
        const boundary = floorToBucket(new Date(time), interval, calendar);
        const steps = direction < 0 && Number(boundary) !== time ? -(count - 1) : direction * count;

        return DateTime.fromJSDate(boundary)
          .setZone(calendar)
          .plus({ [interval]: steps })
          .toMillis();
      };

      let start = selected.start,
        end = selected.end;

      if (mode !== "end") start = shift(start);
      if (mode !== "start") end = shift(end);
      if (mode === "pan" && (start < Number(domain_start) || end > Number(domain_end))) return;

      start = Math.max(Number(domain_start), start);
      end = Math.min(Number(domain_end), end);

      if (start < end) commit({ start, end });

      return;
    } else if (direction) delta = ((direction * domain_ms) / 100) * (event.shiftKey ? 10 : 1);
    if (!delta) return;

    event.preventDefault();
    commit(change({ mode, ...selected, delta }));
  }

  function handlePosition(edge: "start" | "end") {
    const center = PADDING.left + (edge === "start" ? selection_left : selection_right);
    // Put most of each resize target outside the range and leave its center for panning.
    const inward = Math.min(4, selection_width / 3);
    const left = edge === "start" ? center - 28 + inward : center - inward;

    return { left, offset: center - left };
  }
</script>

<svelte:window onkeydowncapture={cancelGesture} />

<div
  class="brush relative w-full cursor-crosshair select-none"
  style:height={`${container_height}px`}
  bind:this={container}
  bind:clientWidth={container_width}
  role="presentation"
  onpointerdown={(event) => begin(event, "new")}
  onpointermove={move}
  onpointerup={stop}
  onpointercancel={stop}
  onlostpointercapture={stop}
>
  {#if inner_width > 0}
    <svg width={container_width} height={container_height}>
      <defs>
        <clipPath id={clip_id}>
          <rect
            x="0"
            y="0"
            width={inner_width}
            height={container_height - PADDING.top - PADDING.bottom}
          />
        </clipPath>
      </defs>
      <g transform="translate({PADDING.left}, {PADDING.top})" clip-path="url(#{clip_id})">
        {#each stacked as series, index (series.key)}
          {const key = $derived(colors.find((c) => c.label === series.key)?.color)}
          {const color = $derived(getColor(key, index))}
          {const is_bar = $derived(barColors?.some((c) => c.label === series.key) ?? false)}

          {#if is_bar}
            <g class={FILL_COLORS[color]}>
              {#each barsFor(series) as bar (bar.index)}
                <rect x={bar.x} y={bar.y} width={bar.width} height={bar.height} />
              {/each}
            </g>
          {/if}
        {/each}

        {#each stacked as series, index (series.key)}
          {const key = $derived(colors.find((c) => c.label === series.key)?.color)}
          {const color = $derived(getColor(key, index))}
          {const is_bar = $derived(barColors?.some((c) => c.label === series.key) ?? false)}
          {const is_scatter = $derived(scatterColors?.some((c) => c.label === series.key) ?? false)}
          {const is_line_only = $derived(
            !is_bar && !is_scatter && (lineColors?.some((c) => c.label === series.key) ?? false)
          )}

          {#if is_scatter}
            <g class={FILL_COLORS[color]}>
              {#each scatterPointsFor(series.key) as point (point.source)}
                <circle cx={point.x} cy={point.y} r="1.5" />
              {/each}
            </g>
          {:else if is_line_only}
            <path class="fill-none stroke-1 {STROKE_COLORS[color]}" d={generateLinePath(series)}
            ></path>
          {:else if !is_bar}
            <path class={FILL_COLORS_LIGHT[color]} d={generateAreaPath(series)}></path>
            <path class="fill-none stroke-1 {STROKE_COLORS[color]}" d={generateLinePath(series)}
            ></path>
          {/if}
        {/each}
        {#each uptime_bands as band, index (band.id)}
          <g data-uptime-band={band.id}>
            <title>{band.label ?? "Uptime"}</title>
            {#each uptimeCellsFor(band.buckets) as cell (cell.start.getTime())}
              <rect
                x={cell.x}
                y={48 + index * 8}
                width={cell.width}
                height="6"
                class={FILL_COLORS[getColor(cell.color)]}
                opacity={cell.opacity}
                data-empty={cell.empty || undefined}
              />
            {/each}
          </g>
        {/each}
      </g>
    </svg>

    {#if show_selection}
      <div
        class="outside"
        style:left={`${PADDING.left}px`}
        style:width={`${selection_left}px`}
      ></div>
      <div
        class="outside"
        style:left={`${PADDING.left + selection_right}px`}
        style:right={`${PADDING.right}px`}
      ></div>
      <div
        data-chart-selection
        class="selection"
        style:left={`${PADDING.left + selection_left}px`}
        style:width={`${selection_width}px`}
      ></div>
      <button
        type="button"
        class="pan js-tg-nohide-dropdown"
        style:left={`${pan_left}px`}
        style:width={`${Math.max(0, pan_right - pan_left)}px`}
        aria-label="Move selected time range"
        onpointerdown={(event) => begin(event, "pan")}
        onkeydown={(event) => keydown(event, "pan")}
      ></button>
      {#each ["start", "end"] as edge (edge)}
        {@const side = edge as "start" | "end"}
        {@const hit = handlePosition(side)}
        <button
          type="button"
          class="handle js-tg-nohide-dropdown"
          class:compact={compact_handles}
          role="slider"
          style:left={`${hit.left}px`}
          aria-label={side === "start" ? "Range start" : "Range end"}
          aria-valuemin={side === "start" ? domain_start?.getTime() : selected.start}
          aria-valuemax={side === "start" ? selected.end : domain_end?.getTime()}
          aria-valuenow={selected[side]}
          aria-valuetext={new Date(selected[side]).toLocaleString()}
          onpointerdown={(event) => begin(event, side)}
          onkeydown={(event) => keydown(event, side)}
        >
          <span class="grip" style:left={`${hit.offset}px`} aria-hidden="true"><span></span></span>
        </button>
      {/each}
    {/if}
  {/if}
</div>

<style>
  .brush {
    touch-action: none;
  }
  .outside {
    position: absolute;
    inset-block: 2px;
    background: var(--background-100);
    opacity: 0.4;
    pointer-events: none;
  }
  .selection {
    position: absolute;
    inset-block: 2px;
    border: 1px solid hsl(var(--primary-hsla) / 1);
    border-radius: 3px;
    pointer-events: none;
    background: repeating-linear-gradient(
      135deg,
      transparent 0 5px,
      hsl(var(--primary-hsla) / 0.17) 5px 6px
    );
  }
  .pan {
    position: absolute;
    inset-block: 2px;
    cursor: grab;
    border-radius: 3px;
  }
  .pan:active {
    cursor: grabbing;
  }
  .handle {
    position: absolute;
    inset-block: 2px;
    width: 28px;
    cursor: ew-resize;
    background: transparent;
    border: 0;
    padding: 0;
    touch-action: none;
  }
  .handle.compact {
    opacity: 0;
  }
  .grip {
    position: absolute;
    top: 50%;
    transform: translate(-50%, -50%);
    display: grid;
    place-items: center;
    width: 9px;
    height: 24px;
    border-radius: 2px;
    background: var(--background-100);
    color: hsl(var(--primary-hsla) / 1);
    pointer-events: none;
  }
  .grip > span {
    width: 5px;
    height: 16px;
    border-inline: 1px solid currentColor;
  }
  button:focus {
    outline: none;
  }
</style>
