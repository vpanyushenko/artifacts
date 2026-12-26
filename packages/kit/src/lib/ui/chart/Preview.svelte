<script lang="ts">
  import { FILL_COLORS, getColor, STROKE_COLORS } from "#lib/utils/colors.js";
  import { scaleLinear, scaleTime } from "d3-scale";
  import { arc, area, curveLinear, curveMonotoneX, curveStep, line, pie } from "d3-shape";
  import type { Arc, Area, Line, Pie, PieArcDatum } from "d3-shape";
  import {
    bucketCenterFor,
    bucketDomain,
    bucketEndFor,
    detectBucketCalendar,
    resolveBucketInterval
  } from "./buckets.js";
  import { resolveShownLabel } from "./channels.js";
  import type {
    ChartCategory,
    ChartPoint,
    ChartSeries,
    ChartStackedPoint,
    ChartStackedSeries
  } from "./channels.js";
  import type { ChartBucketInterval, ChartSeriesOrder, UptimeRuleMatch } from "./chart.d.ts";
  import {
    buildCalendarPreviewRows,
    buildPreviewCategories,
    buildUptimePreviewRows,
    hasPreviewData,
    normalizePreviewRows,
    rankPreviewGroups,
    resolvePreviewSeries,
    samplePreviewRows,
    stackSeries
  } from "./preview.js";
  import { addUnits } from "./units.js";
  import { matchesUptimeRule } from "./uptimeRules.js";

  type PreviewType =
    | "line"
    | "area"
    | "bar"
    | "pie"
    | "scatter"
    | "radar"
    | "stat"
    | "gauge"
    | "calendar"
    | "uptime"
    | "breakdown"
    | "heatmap"
    | "table";

  type Props = {
    type: PreviewType;
    data?: any[];
    bucketInterval?: ChartBucketInterval | null;
    colors?: { label: string; color: string }[];
    /** The label each series shows, keyed by its `z`; a `z` with no entry shows itself. */
    seriesLabels?: Record<string, string>;
    /**
     * `ranked` draws series, slices and groups biggest first; `given` keeps the order the rows
     * supply them, as `ChartCartesian` does. Past each glyph's cap the tail folds into Other.
     */
    seriesOrder?: ChartSeriesOrder;
    color?: string;
    curve?: "linear" | "smooth" | "step";
    units?: string | null;
    value?: number;
    max?: number;
    rules?: { match: UptimeRuleMatch; color: string }[];
    isLoading?: boolean;
    class?: string;
  };

  let {
    type,
    data = [],
    bucketInterval,
    colors = [],
    seriesLabels,
    seriesOrder = "ranked",
    color = "blue",
    curve = "smooth",
    units = "",
    value,
    max,
    rules = [],
    isLoading = false,
    class: classes = ""
  }: Props = $props();

  const HEIGHT = 64;
  const PAD = 4;
  let width = $state(0);

  let rows = $derived(normalizePreviewRows(data));
  let measured = $derived(rows.filter((row) => row.y !== null));
  let resolved_series = $derived(resolvePreviewSeries(rows, { seriesOrder }));
  let series = $derived(resolved_series.series);
  let stacked = $derived(stackSeries(series));
  let categories = $derived(buildPreviewCategories(rows, { seriesOrder }));
  let resolved_value = $derived(value ?? measured.reduce((sum, row) => sum + (row.y ?? 0), 0));
  let resolved_max = $derived(max ?? Math.max(Math.abs(resolved_value) * 1.2, 1));
  let has_data = $derived(hasPreviewData(rows, type, value));
  let curve_fn = $derived.by(() => {
    let curve_factory = curveMonotoneX;

    if (curve === "linear") curve_factory = curveLinear;
    else if (curve === "step") curve_factory = curveStep;

    return curve_factory;
  });

  let all_times = $derived(
    [...new Set(series.flatMap((one) => one.points.map((point) => point.x.getTime())))].sort(
      (a, b) => a - b
    )
  );
  let bucket_interval = $derived(
    resolveBucketInterval(
      all_times.map((ms) => new Date(ms)),
      bucketInterval ?? null,
      resolved_series.downsampled
    )
  );
  let bucket_calendar = $derived(
    detectBucketCalendar(
      all_times.map((ms) => new Date(ms)),
      bucket_interval
    )
  );
  let x_domain = $derived.by(() => {
    if (!all_times.length) return [new Date(0), new Date(1)];
    if (bucket_interval)
      return bucketDomain(
        new Date(all_times[0]),
        new Date(all_times[all_times.length - 1]),
        bucket_interval,
        bucket_calendar
      );
    if (all_times.length === 1) {
      return [new Date(all_times[0] - 1), new Date(all_times[0] + 1)];
    }

    return [new Date(all_times[0]), new Date(all_times[all_times.length - 1])];
  });
  let bar_width = $derived(
    Math.max(1, Math.min(12, ((width - PAD * 2) / Math.max(1, all_times.length)) * 0.78))
  );
  let x_scale = $derived(
    scaleTime()
      .domain(x_domain)
      .range(
        bucket_interval
          ? [PAD, Math.max(PAD, width - PAD)]
          : [PAD + bar_width / 2, Math.max(PAD + bar_width / 2, width - PAD - bar_width / 2)]
      )
  );

  function xAt(time: Date) {
    return x_scale(
      bucket_interval ? bucketCenterFor(time, bucket_interval, bucket_calendar) : time
    );
  }
  function barWidth(time: Date) {
    return bucket_interval
      ? Math.max(
          0,
          (x_scale(bucketEndFor(time, bucket_interval, bucket_calendar)) - x_scale(time)) * 0.78
        )
      : bar_width;
  }

  let y_domain = $derived.by(() => {
    const values =
      type === "area" || type === "bar"
        ? stacked.flatMap((one) => one.points.flatMap((point) => [point.y0, point.y1]))
        : series.flatMap((one) =>
            one.points.flatMap((point) => (point.y === null ? [] : [point.y]))
          );

    if (!values.length) return [0, 1];

    const lo = Math.min(0, ...values);
    const hi = Math.max(0, ...values);

    if (lo === hi) return lo === 0 ? [0, 1] : [Math.min(0, lo), Math.max(0, hi)];

    return [lo, hi];
  });
  let y_scale = $derived(
    scaleLinear()
      .domain(y_domain)
      .range([HEIGHT - PAD, PAD])
  );

  function colorFor(label: string, index: number) {
    return getColor(colors.find((entry) => entry.label === label)?.color, index);
  }

  function linePath(one: ChartSeries) {
    const generator = line() as Line<ChartPoint>;

    return generator
      .defined((point) => point.y !== null)
      .x((point) => xAt(point.x))
      .y((point) => y_scale(point.y ?? 0))
      .curve(curve_fn)(one.points);
  }

  function areaPath(one: ChartStackedSeries) {
    const generator = area() as Area<ChartStackedPoint>;

    return generator
      .defined((point) => point.y !== null)
      .x((point) => xAt(point.x))
      .y0((point) => y_scale(point.y0))
      .y1((point) => y_scale(point.y1))
      .curve(curve_fn)(one.points);
  }

  const pie_layout = (pie as () => Pie<any, ChartCategory>)();
  pie_layout.sort(null).value((entry) => entry.value);
  const pie_arc = (arc as () => Arc<any, PieArcDatum<ChartCategory>>)();
  pie_arc.innerRadius(0).outerRadius(30);
  let slices = $derived(pie_layout(categories));

  let radar_values = $derived.by(() => {
    return categories.map((entry) => entry.value).slice(0, 6);
  });
  let radar_max = $derived(Math.max(1, ...radar_values));

  function radarPoint(value: number, index: number, count: number, radius: number = 28) {
    const angle = (Math.PI * 2 * index) / count - Math.PI / 2;
    const r = radius * (value / radar_max);

    return { x: 32 + Math.cos(angle) * r, y: 32 + Math.sin(angle) * r };
  }

  function radarPoints(values: number[], radius: number = 28) {
    return values
      .map((value, index) => {
        const point = radarPoint(value, index, values.length, radius);

        return `${point.x},${point.y}`;
      })
      .join(" ");
  }

  let calendar_rows = $derived(samplePreviewRows(buildCalendarPreviewRows(rows), 28));
  let calendar_max = $derived(Math.max(1, ...calendar_rows.map((row) => row.y ?? 0)));

  // A breakdown and a table both list groups in the series order, the tail folded into Other. A
  // measured zero or negative group keeps its row; its bar is a stub.
  let ranked_groups = $derived(rankPreviewGroups(rows, { maxGroups: 4, seriesOrder }));
  let ranked_max = $derived(Math.max(1, ...ranked_groups.map((group) => group.value)));

  function groupColor(key: string) {
    if (key.startsWith("Other (")) return "gray";

    return getColor(colors.find((entry) => entry.label === key)?.color ?? color);
  }

  // A week of hours, weekdays down and hours across. Readings fill it in order; cells past the
  // last reading stay empty.
  const HEATMAP_COLUMNS = 24;
  const HEATMAP_ROWS = 7;
  const HEATMAP_CELLS = Array.from({ length: HEATMAP_COLUMNS * HEATMAP_ROWS }, (_, index) => index);
  let heatmap_rows = $derived(
    samplePreviewRows(buildCalendarPreviewRows(rows), HEATMAP_COLUMNS * HEATMAP_ROWS)
  );
  let heatmap_max = $derived(Math.max(1, ...heatmap_rows.map((row) => row.y ?? 0)));
  let uptime_rows = $derived(
    samplePreviewRows(
      buildUptimePreviewRows(rows, rules),
      Math.max(1, Math.min(32, Math.floor(width / 5)))
    )
  );

  function uptimeColor(reading: number) {
    return getColor(rules.find((rule) => matchesUptimeRule(reading, rule.match))?.color ?? color);
  }
</script>

<div
  data-chart-preview={type}
  class="pointer-events-none flex h-16 w-full min-w-0 items-center justify-center overflow-hidden select-none {classes}"
  bind:clientWidth={width}
  inert
  aria-hidden="true"
>
  {#if isLoading}
    <div data-tg-skeleton class="tg-skeleton h-full w-full rounded-md"></div>
  {:else if !has_data}
    <p class="text-xs text-gray-600">No data</p>
  {:else if type === "stat"}
    <code class="max-w-full truncate font-mono text-xl font-bold text-gray-1000">
      {addUnits(resolved_value, units)?.formatted}
    </code>
  {:else if type === "gauge"}
    {@const gauge_color = getColor(color)}
    {@const gauge_pct = Math.min(1, Math.max(0, resolved_value / resolved_max))}
    <div class="relative h-16 w-16 shrink-0">
      <svg viewBox="0 0 64 64" class="h-16 w-16 -rotate-90">
        <circle cx="32" cy="32" r="27" class="fill-none stroke-gray-200" stroke-width="7" />
        <circle
          cx="32"
          cy="32"
          r="27"
          class="fill-none {STROKE_COLORS[gauge_color]}"
          stroke-width="7"
          stroke-linecap="round"
          pathLength="100"
          stroke-dasharray="{gauge_pct * 100} 100"
        />
      </svg>
      <code
        class="absolute inset-0 flex items-center justify-center truncate px-2 font-mono text-[10px] font-bold text-gray-1000"
      >
        {addUnits(resolved_value, units)?.formatted}
      </code>
    </div>
  {:else if type === "pie"}
    <svg viewBox="0 0 64 64" class="h-16 w-16 shrink-0">
      <g transform="translate(32,32)">
        {#each slices as slice, index (slice.data.key)}
          <path d={pie_arc(slice)} class={FILL_COLORS[colorFor(slice.data.key, index)]} />
        {/each}
      </g>
    </svg>
  {:else if type === "radar"}
    {@const radar_color = colorFor(categories[0]?.key ?? "Value", 0)}
    <svg viewBox="0 0 64 64" class="h-16 w-16 shrink-0">
      <circle cx="32" cy="32" r="14" class="fill-none stroke-gray-300" />
      <circle cx="32" cy="32" r="28" class="fill-none stroke-gray-300" />
      {#each radar_values as _, index (index)}
        {@const angle = (Math.PI * 2 * index) / radar_values.length - Math.PI / 2}
        <line
          x1="32"
          y1="32"
          x2={32 + Math.cos(angle) * 28}
          y2={32 + Math.sin(angle) * 28}
          class="stroke-gray-300"
        />
      {/each}
      <polygon
        points={radarPoints(radar_values)}
        class="{FILL_COLORS[radar_color]} {STROKE_COLORS[radar_color]} stroke-2 opacity-40"
      />
      {#each radar_values as value, index (index)}
        {@const point = radarPoint(value, index, radar_values.length)}
        <circle cx={point.x} cy={point.y} r="2" class={FILL_COLORS[radar_color]} />
      {/each}
    </svg>
  {:else if type === "calendar"}
    {@const calendar_color = getColor(color)}
    <svg viewBox="0 0 61 34" class="h-[34px] w-[61px] shrink-0">
      {#each calendar_rows as row, index (`${row.x.getTime()}-${index}`)}
        <rect
          x={(index % 7) * 9}
          y={Math.floor(index / 7) * 9}
          width="7"
          height="7"
          rx="1.5"
          class={FILL_COLORS[calendar_color]}
          opacity={0.18 + ((row.y ?? 0) / calendar_max) * 0.82}
        />
      {/each}
    </svg>
  {:else if type === "breakdown"}
    <svg {width} height={HEIGHT} class="block h-16 w-full">
      {#each ranked_groups as group, index (group.key)}
        <rect
          data-preview-bar
          x={PAD}
          y={PAD + 4 + index * 13}
          width={Math.max(2, ((width - PAD * 2) * Math.max(0, group.value)) / ranked_max)}
          height="8"
          rx="1.5"
          class={FILL_COLORS[groupColor(group.key)]}
        />
      {/each}
    </svg>
  {:else if type === "heatmap"}
    {@const heatmap_color = getColor(color)}
    <svg
      viewBox="0 0 {HEATMAP_COLUMNS * 8 - 2} {HEATMAP_ROWS * 8 - 2}"
      class="block h-auto w-full max-w-[190px] shrink-0"
    >
      {#each HEATMAP_CELLS as index (index)}
        {@const row = heatmap_rows[index]}
        <rect
          data-preview-cell
          x={(index % HEATMAP_COLUMNS) * 8}
          y={Math.floor(index / HEATMAP_COLUMNS) * 8}
          width="6"
          height="6"
          rx="1.5"
          class={FILL_COLORS[row && row.y !== null ? heatmap_color : "gray"]}
          opacity={row && row.y !== null ? 0.18 + (row.y / heatmap_max) * 0.82 : 0.45}
        />
      {/each}
    </svg>
  {:else if type === "table"}
    <div class="flex w-full min-w-0 flex-col px-1">
      {#each ranked_groups as group (group.key)}
        <div
          data-preview-row
          class="flex h-3.5 min-w-0 items-center gap-2 border-b border-gray-alpha-200 text-[10px] leading-none last:border-b-0"
        >
          <span class="min-w-0 flex-1 truncate text-gray-900">
            {resolveShownLabel(seriesLabels, group.key)}
          </span>
          <code class="shrink-0 font-mono text-gray-1000 tabular-nums">
            {addUnits(group.value, units)?.formatted}
          </code>
        </div>
      {/each}
    </div>
  {:else if type === "uptime"}
    <svg {width} height={HEIGHT} class="block h-16 w-full">
      {#each uptime_rows as row, index (`${row.x.getTime()}-${index}`)}
        {@const cell_width = Math.max(1, (width - PAD * 2) / uptime_rows.length - 2)}
        <rect
          x={PAD + index * ((width - PAD * 2) / uptime_rows.length)}
          y="16"
          width={cell_width}
          height="32"
          rx="2"
          class={FILL_COLORS[row.empty || row.y === null ? "gray" : uptimeColor(row.y)]}
          opacity={row.empty || row.y === null ? 0.45 : 0.9}
        />
      {/each}
    </svg>
  {:else if type === "scatter"}
    <svg {width} height={HEIGHT} class="block h-16 w-full">
      {#each series as one, series_index (one.key)}
        {#each one.points as point (`${point.x.getTime()}-${point.row?.z ?? ""}`)}
          {#if point.y !== null}
            <circle
              cx={xAt(point.x)}
              cy={y_scale(point.y)}
              r="2.5"
              class={FILL_COLORS[colorFor(one.key, series_index)]}
            />
          {/if}
        {/each}
      {/each}
    </svg>
  {:else}
    <svg {width} height={HEIGHT} class="block h-16 w-full">
      {#if type === "bar"}
        {#each stacked as one, series_index (one.key)}
          {#each one.points as point (`${point.x.getTime()}-${point.row?.z ?? ""}`)}
            {#if point.y !== null}
              <rect
                x={xAt(point.x) - barWidth(point.x) / 2}
                y={Math.min(y_scale(point.y0), y_scale(point.y1))}
                width={barWidth(point.x)}
                height={Math.max(1, Math.abs(y_scale(point.y0) - y_scale(point.y1)))}
                rx="1"
                class={FILL_COLORS[colorFor(one.key, series_index)]}
              />
            {/if}
          {/each}
        {/each}
      {:else if type === "area"}
        {#each stacked as one, series_index (one.key)}
          <path
            d={areaPath(one)}
            class={FILL_COLORS[colorFor(one.key, series_index)]}
            opacity="0.28"
          />
          <path
            d={linePath({
              key: one.key,
              points: one.points.map((point) => ({
                ...point,
                y: point.y === null ? null : point.y1
              }))
            })}
            class="fill-none {STROKE_COLORS[colorFor(one.key, series_index)]} stroke-[1.5]"
          />
        {/each}
      {:else}
        {#each series as one, series_index (one.key)}
          <path
            d={linePath(one)}
            class="fill-none {STROKE_COLORS[colorFor(one.key, series_index)]} stroke-2"
          />
        {/each}
      {/if}
    </svg>
  {/if}
</div>
