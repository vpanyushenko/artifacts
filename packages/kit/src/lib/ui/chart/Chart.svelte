<script lang="ts">
  import { isTextInputTarget } from "#lib/ui/shortcuts/shortcuts.svelte.js";
  import { BG_COLORS } from "#lib/utils/colors.js";
  import { formatNumberShort } from "#lib/utils/formatters.js";
  import type { SeriesColor } from "#lib/utils/types.d.ts";
  import { scaleBand, scaleLinear, scaleTime } from "d3-scale";
  import { onDestroy, onMount, untrack } from "svelte";
  import type { Snippet } from "svelte";
  import { MediaQuery } from "svelte/reactivity";
  import AnnotationBadge from "./AnnotationBadge.svelte";
  import { buildAnnotationBadges } from "./annotations.js";
  import { listBandRefusals } from "./axis.js";
  import {
    bucketCenterFor,
    bucketDomain,
    bucketEndFor,
    bucketTooltipFormat,
    detectBucketCalendar,
    detectBucketInterval,
    floorToBucket,
    formatBucket,
    isCalendarDateInterval,
    isUtcBucketAlsoLocal,
    snapSelectionToBuckets
  } from "./buckets.js";
  import { collectCategories, collectTimes, resolveShownLabel } from "./channels.js";
  import type { Channel, ChartPoint } from "./channels.js";
  import type {
    ChartBucketInterval,
    ChartMotion,
    ChartSeriesOrder,
    ChartZoomBounds
  } from "./chart.d.ts";
  import { createEntryRegistry, setChartContext } from "./context.svelte.js";
  import type {
    AnnotationGroup,
    ChartAxisConfig,
    ChartBandEntry,
    ChartHoverPoint,
    ChartMarkEntry,
    ChartMarkerEntry
  } from "./context.svelte.js";
  import { getChartGroup, resolveChartSyncKey } from "./group.svelte.js";
  import ChartLabel from "./Label.svelte";
  import MarkerOverlay from "./MarkerOverlay.svelte";
  import { smallestTimeStepMs } from "./math.js";
  import { createChartSpring, motionEnabled } from "./motion.svelte.js";
  import { SERIES_COLORS, seriesColor } from "./palette.js";
  import {
    fitBandLeftInset,
    fitYLabelGutter,
    PLOT_PADDING,
    readXLabelLeftRoom
  } from "./plotPadding.js";
  import { isBucketPending } from "./progress.js";
  import { createBucketClock } from "./progress.svelte.js";
  import { clearSyncHover, getSyncHover, joinSyncTimeline, setSyncHover } from "./sync.svelte.js";
  import ChartTooltip from "./Tooltip.svelte";
  import TooltipFrame from "./TooltipFrame.svelte";
  import { resolveCenteredTooltipTranslate } from "./tooltipPlacement.js";
  import type { TrendVerdict } from "./trendVerdict.js";
  import { addUnits } from "./units.js";
  import { alignYAxis, findOverflow, resolveYAxis } from "./yDomain.js";
  import { fitZoomRange, readBrushedZoomRange, scaleZoomRange } from "./zoomRange.js";

  /**
   * `y` is the axis DOMAIN configuration and it lives here, not on `<ChartAxisY>`: the marks depend
   * on it, and a chart can render with no axis at all.
   */
  type Props = {
    data?: any[];
    x?: Channel;
    z?: Channel;
    /**
     * The label each series shows, keyed by its series key (`z`). Series are told apart by key, so
     * two that share a label stay two series; a key with no entry shows itself.
     */
    seriesLabels?: Record<string, string>;
    /**
     * `ranked` orders the line, area, column, scatter and trend marks' series by total, biggest
     * first; `given` keeps the order their keys first appear in the rows, for a caller whose rows
     * are already in the order it wants. The order decides stacking, the tooltip rows, the palette
     * rotation and which series a mark's `maxSeries` keeps.
     */
    seriesOrder?: ChartSeriesOrder;
    /**
     * `band` lays x out as categories in equal slots (an hour of day, a weekday, a block type),
     * read off each row's `x`. A band has no time to select, bucket or share, so the brush, the
     * time props, `onhover`, a sync key and the time-only marks (trends, projections, annotations)
     * are refused with an error naming them, and the chart stays out of its Card's shared cursor.
     */
    xScale?: "time" | "band";
    /**
     * Band only: the categories in axis order, including any with no rows. Values the rows carry
     * beyond these follow in first-seen order. A mark bringing its own rows draws only the
     * categories known here or in the chart's `data`.
     */
    categories?: (string | number)[];
    /**
     * Band only: the label each category shows on the axis and in the tooltip, keyed by category. A
     * category with no entry shows itself.
     */
    categoryLabels?: Record<string, string>;
    /** Band only: the category under the cursor once per change, and null when it leaves. */
    oncategoryhover?: (category: string | null) => void;
    y?: ChartAxisConfig;
    /**
     * Domain configuration for the right-hand y axis, which marks given `axis="right"` plot
     * against. In `auto` mode its ticks land on the left axis' gridlines.
     */
    yRight?: ChartAxisConfig;
    /** Units for readings on the right-hand axis, as `units` is for the left. */
    rightUnits?: string;
    children?: Snippet;
    showTooltip?: boolean;
    motion?: ChartMotion;
    showHoverTime?: boolean;
    showTooltipHint?: boolean;
    ontooltiphintretire?: () => void;
    onhover?: (time: Date | null) => void;
    timezone?: string;
    units?: string;
    label?: string;
    caption?: string;
    compact?: boolean;
    class?: string;
    height?: string;
    showBrush?: boolean;
    onbrush?: (start: Date, end: Date) => void;
    /**
     * A pinch over the plot (two fingers on a touchscreen, or a trackpad), or Control and the
     * wheel, zooms the time range about the pinch or the pointer; a sideways swipe, two fingers
     * moving sideways, or Shift and the wheel pans it; with focus, + and - zoom about the centre
     * and an arrow step past either edge pans a bucket. The chart then draws the rows it has
     * clipped to its own range, which new `xMin` or `xMax` values put back. Off, it takes no wheel
     * or two-finger input.
     */
    zoomGestures?: boolean;
    /** How far `zoomGestures` may go; anything left out stops at the rows the chart has. */
    zoomBounds?: ChartZoomBounds;
    /**
     * The range `zoomGestures` show: at most every 100 ms while a gesture moves it, then once with
     * `settled` when it stops, which is when to regroup or fetch rows.
     */
    onrange?: (start: Date, end: Date, settled: boolean) => void;
    xMin?: Date;
    xMax?: Date;
    /**
     * Left unset, a chart inside a Card follows the Card's cursor and shares its range and readout.
     * A key of its own, or `false` for none, takes it out of the Card's group.
     */
    syncKey?: string | false;
    minResolution?: number;
    bucketInterval?: ChartBucketInterval | null;
    currentTime?: Date;
    /** Buckets ending after this instant show as So far; omitted, only the current bucket does. */
    incompleteFrom?: Date;
    pendingRanges?: { start: Date; end: Date }[];
    snapTo?: ChartBucketInterval | null;
  };

  let {
    data = [],
    x = "x",
    z,
    seriesLabels,
    seriesOrder = "ranked",
    xScale = "time",
    categories,
    categoryLabels,
    oncategoryhover,
    y = {},
    yRight = {},
    rightUnits = "",
    children,
    showTooltip = true,
    motion = "smooth",
    showHoverTime = true,
    showTooltipHint = true,
    ontooltiphintretire,
    onhover,
    timezone = $bindable("local"),
    units = $bindable(""),
    label = "",
    caption = "",
    compact = false,
    class: classes = "",
    height = "h-96",
    showBrush = false,
    onbrush,
    zoomGestures = false,
    zoomBounds,
    onrange,
    xMin,
    xMax,
    syncKey,
    minResolution,
    snapTo,
    bucketInterval,
    currentTime,
    incompleteFrom,
    pendingRanges
  }: Props = $props();

  const component_id = $props.id();
  const instance_id = `chart-${component_id}`;
  const clip_id = `chart-clip-${component_id}`;
  let is_local_hover = $state(false);
  // A reading the arrow keys put there, which Escape or focus leaving lets go of.
  let is_keyboard_reading = $state(false);
  // The instant the keys read, which a zoomed chart holds on to while its range slides under it.
  let keyboard_time = $state<Date | null>(null);

  let is_band = $derived(xScale === "band");
  let band_categories = $derived(is_band ? collectCategories({ data, x, categories }) : []);
  let category_index = $derived(
    is_band ? new Map(band_categories.map((category, position) => [category, position])) : null
  );
  // One instant per position, reused, so the hover keeps its identity while the pointer moves
  // inside a slot and the tooltip is not rebuilt on every pixel.
  let category_instants = $derived(band_categories.map((_, position) => new Date(position)));
  let band_category_labels = $derived(
    band_categories.map((category) => resolveShownLabel(categoryLabels, category))
  );

  // A band chart's hover names a category, not an instant, so it has nothing to put on a shared
  // cursor and no range to give the Card's time axis.
  const card_group = getChartGroup();
  let sync_key = $derived(is_band ? undefined : resolveChartSyncKey(syncKey, card_group));
  let group = $derived(syncKey === undefined && !is_band ? card_group : null);
  let is_readout_host = $derived(!group || group.host === instance_id);

  const TOOLTIP_GAP = 24;
  const TOOLTIP_HINT_DELAY_MS = 1500;
  const TOOLTIP_HINT_MAX_EXPOSURES = 3;
  const TOOLTIP_HINT_REARM_ROWS = 6;
  const TOOLTIP_HINT_STORAGE_KEY = "tglow-chart-peek-hint";

  function readHintExposures() {
    try {
      return Number(globalThis.localStorage?.getItem(TOOLTIP_HINT_STORAGE_KEY)) || 0;
    } catch {
      return 0;
    }
  }

  function writeHintExposures(count: number) {
    try {
      globalThis.localStorage?.setItem(TOOLTIP_HINT_STORAGE_KEY, String(count));
    } catch {
      /* storage blocked: per-mount behaviour is fine */
    }
  }
  const TOUCH_GESTURE_SLOP_PX = 10;
  /** Thickness of the band drawn along an edge that is hiding values. */
  const OVERFLOW_BAND_PX = 4;

  let container = $state<HTMLDivElement>();
  let container_width = $state(0);
  let container_height = $state(0);
  let observer: ResizeObserver | undefined;

  let tooltip_visible = $state(false);
  let tooltip_peeking = $state(false);
  let tooltip_hint_visible = $state(false);
  let tooltip_hint_retired = $state(readHintExposures() >= TOOLTIP_HINT_MAX_EXPOSURES);
  let tooltip_hint_rearmed = false;
  const touch_query = new MediaQuery("(hover: none), (pointer: coarse)", false);
  let is_touch = $derived(touch_query.current);
  let tooltip_hint_exposures = readHintExposures();
  let tooltip_hint_timer: ReturnType<typeof setTimeout> | undefined;
  let x_position = $state(0);
  let remote_hover_time = $state<Date | null>(null);
  let prev_x_position = $state(0);
  let tooltip_side = $state("left");
  let tooltip_width = $state(0);
  let awaiting_input_after_zoom = $state(false);
  let dismissed_sync_hover: ReturnType<typeof getSyncHover> | undefined;
  let cached_tooltip_width = 0;

  let brushing = $state(false);
  let brush_x_start = $state(0);
  let brush_x_end = $state(0);
  let brush_left = $derived(Math.min(brush_x_start, brush_x_end));
  let brush_right = $derived(Math.max(brush_x_start, brush_x_end));

  const ZOOM_REPORT_EVERY_MS = 100;
  const ZOOM_SETTLE_AFTER_MS = 200;
  // Chromium sends a pinch as wheel deltas whose scale is e^(deltaY / 100), so a pinch zooms the
  // plot as far as the fingers moved.
  const ZOOM_PER_WHEEL_DELTA = 0.01;
  // One mouse-wheel notch arrives as a single delta of about 100, which caps at a 1.65x zoom.
  const ZOOM_WHEEL_MAX_DELTA = 50;
  const ZOOM_KEY_FACTOR = 1.5;
  const WHEEL_LINE_PX = 16;

  // Compared by value, so only a new instant in xMin or xMax counts as a new statement of the range.
  let stated_range_key = $derived(`${xMin?.getTime()}:${xMax?.getTime()}`);
  // With zoomGestures, the range the gestures put the plot at, end exclusive; null draws the range
  // the rows, xMin and xMax give, as a chart without gestures does. Gestures assign it, and new
  // xMin or xMax values put it back to null.
  let zoom_range = $derived.by((): { start: number; end: number } | null => {
    void stated_range_key;

    return null;
  });
  let pending_zoom_gesture = { zoom_log: 0, anchor_ratio: 0.5, pan_px: 0 };
  let zoom_frame = 0;
  let zoom_settle_timer: ReturnType<typeof setTimeout> | undefined;
  let last_zoom_report_at = -Infinity;
  let has_unsettled_zoom = false;
  // A run of wheel events pans the chart or scrolls the page as its first event said, so a vertical
  // scroll with a little sideways drift never nudges the range.
  let last_wheel_at = -Infinity;
  let wheel_axis: "x" | "y" = "y";
  // Safari reports a pinch as its own gesture events; any wheel it also sends belongs to them.
  let safari_gesture_scale = 1;
  let is_safari_gesture = false;
  // Touch pointers down on the plot, by id. Only the handlers read them, so the map is not state.
  const touch_pointers = new Map<number, { x: number; y: number }>();
  // The first two fingers as last applied; null while fewer than two are down.
  let touch_pinch: { distance: number; mid_x: number } | null = null;
  // From a second finger landing until every finger has lifted: the one-finger reading waits.
  let is_touch_pinch = false;

  let mark_entries: ChartMarkEntry[] = $state([]);
  const marks = createEntryRegistry(mark_entries);

  let band_entries: ChartBandEntry[] = $state([]);
  const bands = createEntryRegistry(band_entries);

  let marker_entries: ChartMarkerEntry[] = $state([]);
  const markers = createEntryRegistry(marker_entries);

  let annotation_groups: AnnotationGroup[] = $state([]);

  /** The axis's own formatter, published back up so the tooltip renders the same number it does. */
  let axis_format = $state<((value: number) => string) | null>(null);

  // Each y axis' gutter fits its widest label as drawn, and a right axis needs the room the left one
  // has. Inside a Card every plot takes the widest gutters so their time axes line up.
  let y_label_widths = $state({ left: 0, right: 0 });
  let has_right_axis = $derived(mark_entries.some((entry) => entry.axis === "right"));
  let left_gutter = $derived(fitYLabelGutter(y_label_widths.left));
  let right_gutter = $derived(
    has_right_axis ? fitYLabelGutter(y_label_widths.right) : PLOT_PADDING.right
  );
  let plot_padding = $derived({
    top: PLOT_PADDING.top,
    right: Math.max(right_gutter, group?.rightGutter ?? 0),
    bottom: PLOT_PADDING.bottom,
    left: Math.max(left_gutter, group?.leftGutter ?? 0)
  });
  let inner_width = $derived(Math.max(0, container_width - plot_padding.left - plot_padding.right));
  // How far left of the plot an x label may start: clear of the y labels when a left axis draws them.
  let x_label_left_room = $derived(
    readXLabelLeftRoom({ gutter: plot_padding.left, hasYLabels: y_label_widths.left > 0 })
  );
  let inner_height = $derived(
    Math.max(0, container_height - plot_padding.top - plot_padding.bottom)
  );

  // Scales derive from the UNION of every registered mark, which is what lets a mark carrying its
  // own dataset widen the axes instead of being clipped to the first mark's range.
  let all_series = $derived(mark_entries.flatMap((entry) => entry.series));
  // A band's dates are the chart's too: its range can run on past the projection it surrounds, as
  // when the estimate reaches zero weeks before the high bound does, and the plot and the hover
  // reach as far as the range does.
  let band_series = $derived(
    band_entries.map((entry) => ({
      key: entry.label ?? "",
      points: entry.rows.map((row) => ({ x: row.x, y: null, row }))
    }))
  );
  let times = $derived(collectTimes([...all_series, ...band_series]));
  // Whether any mark carries a row. A band chart's fixed category list keeps its slots on the axis
  // with no rows at all, and is still empty.
  let has_rows = $derived(times.length > 0);

  // Marks that actually carry rows. Geometry decisions — bucket cadence, column lanes — are votes,
  // and a mark holding nothing has no opinion to cast.
  let drawing_entries = $derived(
    mark_entries.filter((entry) => entry.series.some((one) => one.points.length))
  );

  // Union of what each mark REPORTED, not a measurement of the raw points: a stacked mark reports
  // the extent of its bands, and measuring raw values here would clip every stack.
  let extent = $derived(measureExtent("left"));
  let right_extent = $derived(measureExtent("right"));

  function measureExtent(side: "left" | "right") {
    let lo = Infinity;
    let hi = -Infinity;

    for (const entry of mark_entries) {
      if (!entry.extent || (entry.axis ?? "left") !== side) continue;
      if (entry.extent[0] < lo) lo = entry.extent[0];
      if (entry.extent[1] > hi) hi = entry.extent[1];
    }

    return Number.isFinite(lo) && Number.isFinite(hi) ? ([lo, hi] as [number, number]) : null;
  }

  /**
   * Bucket geometry applies only when every mark AGREES on the granularity.
   *
   * Detecting once over the union was wrong for mixed cadence: an hourly overlay on daily columns
   * makes the union look hourly, and each daily bar then draws a one-hour-wide sliver. A
   * downsampled mark reports null and takes the chart continuous with it, because binning keeps
   * alignment but destroys spacing and bucket detection reads spacing.
   */
  let interval = $derived.by(() => {
    if (is_band) return null;
    if (mark_entries.some((entry) => entry.downsampled)) return null;
    if (bucketInterval !== undefined) return bucketInterval;

    // A mark holding no rows has no cadence to report, and counting its `null` as a dissenting vote
    // takes the whole chart continuous — an empty overlay beside daily columns redraws them as
    // slivers at the smallest gap.
    const reported = drawing_entries
      .filter((entry) => entry.interval !== undefined)
      .map((entry) => entry.interval);

    if (!reported.length) return detectBucketInterval(times);

    return reported.every((one) => one === reported[0]) ? (reported[0] ?? null) : null;
  });

  // Which calendar the buckets were cut in, read from the rows: UTC days for Tailglow's rollups, the
  // viewer's days for a caller that buckets by them. Every floor, span and label below uses it.
  let bucket_calendar = $derived(detectBucketCalendar(times, interval));

  const clock = createBucketClock(() => ({ interval, currentTime, calendar: bucket_calendar }));

  function isPending(point: ChartPoint) {
    return Boolean(
      interval &&
      !point.projected &&
      point.x <= clock.current &&
      isBucketPending({
        start: point.x,
        end: bucketEndFor(point.x, interval, bucket_calendar),
        currentTime: clock.current,
        incompleteFrom,
        pendingRanges
      })
    );
  }

  /**
   * Column lanes, allocated across EVERY column mark rather than within each one.
   *
   * A mark only knows its own series, so two single-series column marks each conclude they are the
   * only one, take the full bucket width and draw at the same x. Splitting a bucket is a decision
   * about the bucket, which belongs to whoever owns it.
   */
  let lanes = $derived.by(() => {
    const assigned: Map<string, { offset: number; total: number }> = new Map();
    let offset = 0;

    // Empty marks are skipped so an overlay with no rows does not reserve blank width and narrow
    // the bars that do have data.
    for (const entry of drawing_entries) {
      if (!entry.lanes) continue;

      assigned.set(entry.id, { offset, total: 0 });
      offset += entry.lanes;
    }

    for (const lane of assigned.values()) lane.total = offset;
    return assigned;
  });

  /**
   * Series keys are numbered once across all marks, so a key keeps its colour whichever mark draws
   * it and whatever order the marks mounted in.
   */
  // Series that take their colour from the palette rather than from the caller or a source series.
  let palette_size = $derived(
    new Set(
      all_series
        .filter((series) => !series.color && !series.isOther && series.derivedFrom == null)
        .map((series) => series.key)
    ).size
  );
  let palette_offset = $derived(group ? group.paletteOffset(instance_id) : 0);

  let color_by_key = $derived.by(() => {
    const assigned: Map<string, SeriesColor> = new Map();
    const taken: Set<string> = new Set();

    // A colour the caller PINNED is honoured first and removed from the rotation, so an
    // auto-assigned series never lands on the same one.
    for (const series of all_series) {
      if (!series.color || assigned.has(series.key)) continue;

      assigned.set(series.key, series.color);
      taken.add(series.color);
    }

    let palette_index = palette_offset;
    const next = () => {
      // Bounded by the palette length: with every colour pinned there is nothing left to skip to,
      // and an unbounded search hangs the render instead of reusing one.
      for (let step = 0; step < SERIES_COLORS.length; step++) {
        const color = seriesColor(palette_index++);

        if (!taken.has(color)) return color;
      }

      return seriesColor(palette_index++);
    };

    for (const series of all_series) {
      if (assigned.has(series.key)) continue;
      // A folded "Other" row is always gray and does NOT consume a palette slot, so adding or
      // removing it never shifts the colour of a real series.
      if (series.isOther) {
        assigned.set(series.key, "gray");
        continue;
      }

      // A DERIVED series (a fitted trend) takes the colour of what it came from, resolved below once
      // every source has one. Its own colour would give four series eight colours and no pairing.
      if (series.derivedFrom != null) continue;

      assigned.set(series.key, next());
    }

    for (const series of all_series) {
      if (assigned.has(series.key) || series.derivedFrom == null) continue;

      assigned.set(series.key, assigned.get(series.derivedFrom) ?? "gray");
    }

    return assigned;
  });

  const SECOND_MS = 1000;
  const MINUTE_MS = 60 * SECOND_MS;
  const HOUR_MS = 60 * MINUTE_MS;
  const DAY_MS = 24 * HOUR_MS;

  // Readings with no time of day, all at UTC midnight, are calendar dates: they read in UTC, where
  // they were cut, and carry no zone. A reading with a time of day is an instant and reads in the
  // chart's zone, even where minResolution shows it only to the day.
  let are_calendar_dates = $derived(
    times.length > 0 && times.every((time) => time.getTime() % DAY_MS === 0)
  );

  /**
   * The unit a continuous tooltip names an instant in: the finest one its timestamps actually
   * carry, floored by `minResolution`.
   *
   * Minutes are judged in the DISPLAY zone, because an hour-aligned UTC instant sits at :30 in a
   * half-hour-offset zone and an epoch test would drop the minutes from a label reading 6:30 PM.
   */
  let instant_unit_ms = $derived.by(() => {
    const utc = timezone === "utc";
    let carries_seconds = false;
    let carries_minutes = false;
    let carries_time_of_day = false;

    let seconds_count = 0;

    for (const time of times) {
      const ms = time.getTime();

      if (ms % MINUTE_MS !== 0) seconds_count += 1;
      if ((utc ? time.getUTCMinutes() : time.getMinutes()) !== 0) carries_minutes = true;
      if (ms % DAY_MS !== 0) carries_time_of_day = true;
    }

    // Seconds only where most readings carry them, so one reading taken now does not put seconds
    // on a chart of hourly ones.
    carries_seconds = seconds_count > times.length / 2;

    let unit = DAY_MS;

    if (carries_seconds) unit = SECOND_MS;
    else if (carries_minutes) unit = MINUTE_MS;
    else if (carries_time_of_day) unit = HOUR_MS;

    return Math.max(unit, minResolution || 0);
  });

  /** This chart's own domain, before a Card group widens it to match its neighbours. */
  let own_domain = $derived.by((): [Date, Date] => {
    // One unit per category position, so `xScale` agrees with the band slots for any consumer that
    // reads it instead of `xAt`.
    if (is_band) return [new Date(0), new Date(Math.max(1, band_categories.length))];

    if (!times.length) {
      // With no data, fall back to the requested range so the axis still shows the period the
      // caller asked for instead of collapsing to a zero-width domain at "now". A single-sided
      // prop anchors both ends, and the pair is ordered so the domain can never reverse.
      let provided_start = new Date();

      if (xMin instanceof Date) provided_start = xMin;
      else if (xMax instanceof Date) provided_start = xMax;

      const provided_end = xMax instanceof Date ? xMax : provided_start;
      const fallback_start = provided_start <= provided_end ? provided_start : provided_end;
      const fallback_end = provided_start <= provided_end ? provided_end : provided_start;

      return [fallback_start, fallback_end];
    }

    const has_min = xMin instanceof Date;
    const has_max = xMax instanceof Date;
    const domain_start = has_min ? xMin : times[0];
    const domain_end = has_max ? xMax : times[times.length - 1];

    // Whole buckets, no padding. The bucket boundaries are the plot edges, so there is no region
    // of the plot that belongs to no bucket.
    if (interval) return bucketDomain(domain_start, domain_end, interval, bucket_calendar);

    // A data-derived domain is padded by half the smallest gap so the end marks clear the plot
    // edges; a bound the caller STATED is neither padded nor rounded, since widening it makes the
    // plot cover instants the selection excluded and they report n/a.
    //
    // Deliberately NOT `nice()`d: the axis sizes labels from a probe over this domain, so a wider
    // domain estimates a longer label and starves the fit test down to two edge-pinned ticks.
    const half_step = smallestTimeStepMs(times) / 2;

    return [
      has_min ? domain_start : new Date(domain_start.getTime() - half_step),
      has_max ? domain_end : new Date(domain_end.getTime() + half_step)
    ];
  });

  // A chart with no rows and no stated bounds has no range to contribute, only a fallback at "now".
  let reported_domain = $derived(
    times.length || xMin instanceof Date || xMax instanceof Date ? own_domain : null
  );

  /**
   * How far gestures may take the range, end exclusive: the stated bounds, else the rows' extent
   * (and the stated xMin and xMax where they reach further), with a narrowest span of two of the
   * rows' steps. A bucketed chart's bounds are whole buckets, as its domain is.
   */
  let zoom_limits = $derived.by(() => {
    const [base_start, base_end] = (group?.domain ?? own_domain).map((date) => date.getTime());
    let start_ms = base_start;
    let end_ms = base_end;

    if (times.length) {
      const first = times[0];
      const last = times[times.length - 1];
      const half_step = smallestTimeStepMs(times) / 2;
      let data_domain = [first.getTime() - half_step, last.getTime() + half_step];

      if (interval) {
        data_domain = bucketDomain(first, last, interval, bucket_calendar).map((date) =>
          date.getTime()
        );
      }

      start_ms = Math.min(start_ms, data_domain[0]);
      end_ms = Math.max(end_ms, data_domain[1]);
    }

    if (zoomBounds?.start) {
      start_ms = interval
        ? floorToBucket(zoomBounds.start, interval, bucket_calendar).getTime()
        : zoomBounds.start.getTime();
    }

    if (zoomBounds?.end) {
      end_ms = interval
        ? bucketEndFor(zoomBounds.end, interval, bucket_calendar).getTime()
        : zoomBounds.end.getTime();
    }

    end_ms = Math.max(end_ms, start_ms + 1);

    const full_span = end_ms - start_ms;
    const max_span = Math.min(full_span, zoomBounds?.maxSpanMs ?? full_span);
    const min_span = Math.min(
      max_span,
      zoomBounds?.minSpanMs ?? Math.max(MINUTE_MS, smallestTimeStepMs(times) * 2)
    );

    return { start_ms, end_ms, min_span, max_span };
  });

  // The range the gestures put the plot at, inside the bounds as they are now: bounds that narrow
  // after a zoom narrow the range with them.
  let fitted_zoom_range = $derived(zoom_range ? fitZoomRange(zoom_range, zoom_limits) : null);

  // The group's domain is already exact scale edges, so it is used as is rather than being run
  // through `bucketDomain` again, which would add a bucket past an exclusive end.
  let target_x_scale = $derived(
    scaleTime()
      .domain(
        zoomGestures && fitted_zoom_range
          ? [new Date(fitted_zoom_range.start), new Date(fitted_zoom_range.end)]
          : (group?.domain ?? own_domain)
      )
      .range([0, inner_width])
  );

  let y_axis = $derived(
    resolveYAxis({
      mode: y.mode,
      min: y.min,
      max: y.max,
      extent,
      ticks: y.ticks,
      height: inner_height
    })
  );
  let target_y_domain = $derived(y_axis.domain);
  let right_axis = $derived(
    has_right_axis
      ? alignYAxis({
          left: y_axis,
          extent: right_extent,
          mode: yRight.mode,
          min: yRight.min,
          max: yRight.max
        })
      : null
  );
  const viewport = createChartSpring(
    () => {
      const [start, end] = target_x_scale.domain();

      return {
        start: Number(start) / 60_000,
        end: Number(end) / 60_000,
        low: target_y_domain[0],
        high: target_y_domain[1],
        right_low: right_axis?.domain[0] ?? 0,
        right_high: right_axis?.domain[1] ?? 1
      };
    },
    () => motion,
    {
      stiffness: 0.2,
      damping: 0.85,
      // The first measured height refits the y domain; that lands at once rather than animating.
      // A different set of categories is a different axis, not the same one moving.
      reset: () =>
        `${Boolean(times.length)}:${interval}:${inner_height > 0}:${band_categories.length}`
    }
  );
  let x_scale = $derived(
    scaleTime()
      .domain([new Date(viewport.current.start * 60_000), new Date(viewport.current.end * 60_000)])
      .range([0, inner_width])
  );
  let y_domain = $derived<[number, number]>([viewport.current.low, viewport.current.high]);
  let y_scale = $derived(scaleLinear().domain(y_domain).range([inner_height, 0]));
  let y_right_domain = $derived<[number, number]>([
    viewport.current.right_low,
    viewport.current.right_high
  ]);
  let y_right_scale = $derived(scaleLinear().domain(y_right_domain).range([inner_height, 0]));
  let overflow = $derived(findOverflow(target_y_domain, extent));

  // The first category's label, as AxisX draws it, which the slots move over for.
  let band_first_label_px = $state(0);
  let band_left_inset = $derived(
    is_band
      ? fitBandLeftInset({
          width: inner_width,
          count: band_categories.length,
          firstLabelPx: band_first_label_px,
          leftRoom: x_label_left_room
        })
      : 0
  );

  // Unpadded, like a bucket axis: each slot is a category's whole share of the plot, and a column
  // mark's own `padding` makes the gap between columns. In a narrow chart the slots start a little
  // in from the left, so the first label, centred on its column, keeps clear of the y labels.
  let x_band = $derived(
    scaleBand<number>()
      .domain(band_categories.map((_, position) => position))
      .range([band_left_inset, inner_width])
  );

  /**
   * Pixel anchor for a timestamp: the midpoint of its bucket, or the instant itself when the data
   * is continuous. Every mark drawn for a bucket resolves through here, which is what keeps a line
   * overlay sitting on top of the columns underneath it. On a band scale the "timestamp" is a
   * category position, and the anchor is the middle of its slot.
   */
  function xAt(time: Date): number {
    if (!time) return 0;
    if (is_band) return (x_band(time.getTime()) ?? 0) + x_band.bandwidth() / 2;

    return x_scale(interval ? bucketCenterFor(time, interval, bucket_calendar) : time);
  }

  /**
   * Pixel span a timestamp occupies. Bucketed rows own their whole bucket; continuous rows straddle
   * their timestamp by half the smallest gap, which is the width columns already assumed. A
   * category owns its whole band slot.
   */
  function xEdges(time: Date): [number, number] {
    if (!time) return [0, 0];
    if (is_band) {
      const start = x_band(time.getTime()) ?? 0;

      return [start, start + x_band.bandwidth()];
    }

    if (interval) {
      return [
        x_scale(floorToBucket(time, interval, bucket_calendar)),
        x_scale(bucketEndFor(time, interval, bucket_calendar))
      ];
    }

    const half_step = smallestTimeStepMs(times) / 2 || 1;

    return [
      x_scale(new Date(time.getTime() - half_step)),
      x_scale(new Date(time.getTime() + half_step))
    ];
  }

  let annotationBadges = $derived.by(() => {
    if (!ctx.annotationGroups.length || !inner_width) return [];

    const [domain_start, domain_end] = x_scale.domain();

    return ctx.annotationGroups.flatMap((group) =>
      buildAnnotationBadges({
        annotations: group.annotations ?? [],
        domainStart: domain_start.getTime(),
        domainEnd: domain_end.getTime(),
        toPixel: (value) => x_scale(new Date(value)),
        width: inner_width,
        edgeSpacePx: { left: plot_padding.left, right: plot_padding.right }
      }).map((badge) => ({ ...badge, color: group.color, group }))
    );
  });

  /**
   * The bucket the cursor is inside, for bucketed data. Buckets tile the domain, so this is always
   * a real bucket even where no row exists — hovering a month with no data names that month rather
   * than the nearest month that does.
   */
  let hovered_bucket = $derived.by(() => {
    if (!interval || !times.length) return null;

    // The domain end is the last bucket's exclusive end, so inverting the right-edge pixel lands on
    // the bucket AFTER the last one. Clamp inside the domain.
    const domain = x_scale.domain();
    const hovered_ms = x_scale.invert(x_position).getTime();
    const clamped_ms = Math.min(hovered_ms, domain[1].getTime() - 1);

    return floorToBucket(new Date(clamped_ms), interval, bucket_calendar);
  });

  /**
   * The category slot the cursor is inside, as its position. Slots tile the plot like buckets do,
   * so an empty category is hovered by name too, but a chart with no rows lights none over its No
   * data.
   */
  let hovered_category = $derived.by(() => {
    if (!is_band || !has_rows || !band_categories.length || inner_width <= 0) return null;

    const position = Math.floor((x_position - band_left_inset) / x_band.step());

    return category_instants[Math.min(band_categories.length - 1, Math.max(0, position))];
  });

  let nearest_time = $derived.by(() => {
    if (!times.length) return null;

    const hover_ms =
      !is_local_hover && remote_hover_time
        ? remote_hover_time.getTime()
        : x_scale.invert(x_position).getTime();

    let best = times[0];
    let best_dist = Infinity;

    for (const time of times) {
      const dist = Math.abs(time.getTime() - hover_ms);

      if (dist < best_dist) {
        best_dist = dist;
        best = time;
      }
    }

    return best;
  });

  // The crosshair keeps to the nearest reading within the readings' typical spacing (the median),
  // so across uneven readings it glides from one to the next instead of running free between them
  // and jumping onto each; only a real gap, wider than that, reads as no data.
  let snap_threshold = $derived.by(() => {
    if (times.length < 2) return 30;

    const steps = times
      .slice(1)
      .map((time, index) => Math.abs(x_scale(time) - x_scale(times[index])))
      .sort((a, b) => a - b);

    return Math.max(30, steps[Math.floor(steps.length / 2)]);
  });

  let snapped_x = $derived.by(() => {
    if (!times.length) return x_position;
    if (interval) {
      // An empty bucket still gets a crosshair at its own center.
      return hovered_bucket
        ? x_scale(bucketCenterFor(hovered_bucket, interval, bucket_calendar))
        : x_position;
    }

    return nearest_time ? x_scale(nearest_time) : x_position;
  });

  let snap_in_range = $derived.by(() => {
    if (!times.length) return false;
    if (interval) return Boolean(hovered_bucket);

    return Math.abs(snapped_x - x_position) < snap_threshold;
  });

  /**
   * The instant this chart is reporting: the bucket under the cursor, or the nearest timestamp
   * within the snap radius.
   */
  let hover_time = $derived.by(() => {
    if (!tooltip_visible || awaiting_input_after_zoom) return null;
    // A band chart shares no cursor, so the slot under its own pointer is the only reading.
    if (is_band) return hovered_category;
    // A key's reading names its instant, so a range the keys slide does not move it to a neighbour.
    if (zoomGestures && is_keyboard_reading && keyboard_time) return keyboard_time;
    // A remote timestamp stays authoritative while the viewport animates beneath it.
    if (!is_local_hover) {
      if (!remote_hover_time) return null;
      if (interval) return floorToBucket(remote_hover_time, interval, bucket_calendar);

      return nearest_time && Math.abs(xAt(nearest_time) - xAt(remote_hover_time)) < snap_threshold
        ? nearest_time
        : null;
    }

    let snapped_hover_time: Date | null = null;

    if (snap_in_range && interval) snapped_hover_time = hovered_bucket;
    else if (snap_in_range) snapped_hover_time = nearest_time;

    return snapped_hover_time;
  });

  const hover_position = createChartSpring(
    () => (hover_time ? xAt(hover_time) : x_position),
    () => motion,
    { reset: () => Boolean(hover_time) }
  );
  let focus_x = $derived(hover_position.current);
  let has_columns = $derived(drawing_entries.some((entry) => entry.type === "column"));
  let hover_span = $derived(hover_time ? xEdges(hover_time) : [focus_x, focus_x]);
  let hover_time_width = $state(0);
  let hover_axis_label = $derived.by(() => {
    if (!hover_time) return "";
    if (is_band) return band_category_labels[hover_time.getTime()] ?? "";

    let format = "LLL d, h:mm a";

    if (interval === "month") format = "LLL yyyy";
    else if (interval === "week") format = "'Week of' LLL d";
    else if (interval === "day") format = "LLL d";

    const date = interval
      ? formatBucket(hover_time, interval, format, timezone, bucket_calendar)
      : hover_time.toLocaleString("en-US", {
          month: "short",
          day: "numeric",
          ...(instant_unit_ms < DAY_MS ? { hour: "numeric", minute: "2-digit" } : {}),
          ...(instant_unit_ms < MINUTE_MS ? { second: "2-digit" } : {}),
          timeZone: are_calendar_dates || timezone === "utc" ? "UTC" : undefined
        });

    // A day the viewer is in is just that day; one cut in UTC says so, unless the viewer sits at
    // UTC's offset all through it and it is their day too.
    let zone: string | undefined = new Intl.DateTimeFormat("en-US", { timeZoneName: "short" })
      .formatToParts(hover_time)
      .find((part) => part.type === "timeZoneName")?.value;

    if (interval && isCalendarDateInterval(interval)) {
      zone =
        bucket_calendar === "utc" && !isUtcBucketAlsoLocal(hover_time, interval)
          ? "UTC"
          : undefined;
    } else if (are_calendar_dates) {
      zone = undefined;
    } else if (timezone === "utc") {
      zone = "UTC";
    }

    return zone ? `${date} ${zone}` : date;
  });

  // Reported whether this chart's own pointer or a synced peer's put the crosshair there, so a
  // caller can show its own readout of the instant instead of the tooltip. A chart removed mid-hover
  // never sees the pointer leave, so it reports null on the way out.
  let reported_hover_ms: number | null = null;
  $effect(() => {
    const time = hover_time;
    const time_ms = time ? time.getTime() : null;

    untrack(() => {
      if (time_ms === reported_hover_ms) return;

      reported_hover_ms = time_ms;
      onhover?.(time);
    });
  });
  onDestroy(() => {
    if (reported_hover_ms !== null) onhover?.(null);
  });

  let reported_category: string | null = null;
  $effect(() => {
    const category = is_band && hover_time ? (band_categories[hover_time.getTime()] ?? null) : null;

    untrack(() => {
      if (category === reported_category) return;

      reported_category = category;
      oncategoryhover?.(category);
    });
  });
  onDestroy(() => {
    if (reported_category !== null) oncategoryhover?.(null);
  });

  /**
   * One series' reading at `hover_time`.
   *
   * Bucketed data matches by CONTAINMENT and nothing else: a miss returns null, which the tooltip
   * renders as "n/a" against the hovered bucket's own name. Falling through to a nearest match
   * would report a neighbouring bucket's number under the heading of the one being pointed at.
   */
  function pointAt(points: ChartPoint[]) {
    const time = hover_time;

    if (!time) return null;

    // Categories, like buckets, match exactly: a neighbour's value is not this category's reading.
    if (is_band) return points.find((point) => point.x.getTime() === time.getTime()) ?? null;

    if (interval) {
      const target = time.getTime();

      return (
        points.find(
          (point) => floorToBucket(point.x, interval, bucket_calendar).getTime() === target
        ) ?? null
      );
    }

    let best = null;
    let best_distance = Infinity;

    for (const point of points) {
      const distance = Math.abs(point.x.getTime() - time.getTime());

      if (distance < best_distance) {
        best_distance = distance;
        best = point;
      }
    }

    if (!best) return null;

    // Measured against the hovered instant's pixel rather than `x_position`, because a synced hover
    // has no local pointer: `x_position` still holds wherever this chart's cursor last was.
    return Math.abs(xAt(best.x) - xAt(time)) <= snap_threshold ? best : null;
  }

  /**
   * A series with no reading here stays in the list carrying a null point rather than dropping out.
   * The tooltip's row set has to be stable or it resizes under the pointer, and a bucket where
   * nothing was measured has to say so — a series that silently vanishes reads as a broken chart.
   */
  let hover_points: ChartHoverPoint[] = $derived.by(() => {
    if (!hover_time) return [];

    // One row per key, because a series is often drawn by more than one mark — an area under a
    // line is the common case. Within a key, the first mark holding a real reading at this instant
    // wins, not simply the first mark: a forecast overlay shares its base mark's key but covers the
    // buckets the base mark stops at, and first-registered-wins read those as "n/a" forever.
    const by_key: Map<string, typeof all_series> = new Map();

    for (const series of all_series) {
      const group = by_key.get(series.key);

      if (group) group.push(series);
      else by_key.set(series.key, [series]);
    }

    return [...by_key.values()].map((group) => {
      // A measured reading beats a projected one regardless of which mark registered first —
      // switching chart types remounts the base mark AFTER a forecast overlay, and order-dependent
      // selection would flip the in-progress bucket's tooltip to the projection until reload.
      let found = null;
      let projected_point: ChartPoint | null = null;

      for (const series of group) {
        const candidate = pointAt(series.points);

        if (candidate?.y == null) continue;
        if (candidate.projected) projected_point = candidate;
        if (!found || (found.projected && !candidate.projected)) found = candidate;
      }

      // Past the projection's last point the band can still run on, and its own estimate between
      // its bounds is the reading there.
      if (!found) found = readBandPoint(group[0].key, hover_time);

      const point = found?.y == null ? { x: hover_time, y: null, row: found?.row ?? null } : found;
      const in_progress = Boolean(found && !found.projected && projected_point);

      return {
        key: group[0].key,
        color: color_by_key.get(group[0].key) ?? "gray",
        point,
        // A measured winner with a projected sibling at the same instant is the in-progress
        // bucket: the reading is real but not final, and the tooltip says so. The sibling itself
        // survives so the row can also state the landing the fit expects.
        inProgress: in_progress,
        projection: in_progress ? projected_point : null,
        // Any mark for this key flagging its fit as low confidence flags the row.
        warn: group.some((series) => series.warn),
        verdict: group[0].verdict,
        derivedFrom: group[0].derivedFrom
      };
    });
  });

  // A formatter the caller DECLARED wins, so the axis and the tooltip agree wherever one was given.
  // Absent that, the tooltip formats exactly: it reports a single value, where the axis renders a
  // scale and stays compact. Without `exact` a currency tooltip drops its trailing cent.
  //
  // `addUnits` runs even with no units, because it is what rounds and groups the number. Skipping it
  // put a raw float in the tooltip: an averaged bucket reads `2811.7115092984277`.
  let value_format = $derived.by(() => {
    if (axis_format) return axis_format;
    if (y.format) return y.format;
    // Compact trades the exact reading for scanability: unit-carrying values reuse the axis'
    // abbreviation, bare counts go through Intl compact notation.
    if (compact)
      return (value: number) =>
        units ? addUnits(value, units, { exact: false }).formatted : formatNumberShort(value);

    return (value: number) => addUnits(value, units, { exact: true }).formatted;
  });

  let right_value_format = $derived.by(() => {
    if (yRight.format) return yRight.format;
    if (compact)
      return (value: number) =>
        rightUnits
          ? addUnits(value, rightUnits, { exact: false }).formatted
          : formatNumberShort(value);

    return (value: number) => addUnits(value, rightUnits, { exact: true }).formatted;
  });

  let axis_by_key = $derived(
    new Map(
      mark_entries.flatMap((entry) =>
        entry.series.map((series) => [series.key, entry.axis ?? "left"] as const)
      )
    )
  );

  function formatValue(value: number | null, side: "left" | "right" = "left") {
    if (value === null) return "n/a";

    return side === "right" ? right_value_format(value) : value_format(value);
  }

  /** A bucket still filling has not reported yet, which n/a would misread as nothing measured. */
  function formatReading(point: ChartPoint, side: "left" | "right") {
    if (point.y === null && isPending(point)) return "in progress";

    return formatValue(point.y, side);
  }

  const ctx = setChartContext({
    get width() {
      return inner_width;
    },
    get height() {
      return inner_height;
    },
    get padding() {
      return plot_padding;
    },
    get xScaleType() {
      return xScale;
    },
    get categories() {
      return band_category_labels;
    },
    get xScale() {
      return x_scale;
    },
    get yScale() {
      return y_scale;
    },
    get yDomain() {
      return y_domain;
    },
    get yConfig() {
      return y;
    },
    get yTicks() {
      return y_axis.ticks;
    },
    get yRightScale() {
      return y_right_scale;
    },
    get yRightDomain() {
      return y_right_domain;
    },
    get yRightTicks() {
      return right_axis?.ticks ?? [];
    },
    get yRightConfig() {
      return yRight;
    },
    get times() {
      return times;
    },
    get interval() {
      return interval;
    },
    get bucketCalendar() {
      return bucket_calendar;
    },
    get timezone() {
      return timezone;
    },
    get motion() {
      return motion;
    },
    get seriesOrder() {
      return seriesOrder;
    },
    get hoverX() {
      return hover_time ? focus_x : null;
    },
    get hoverLabelX() {
      const left = Math.max(
        0,
        Math.min(
          container_width - hover_time_width,
          plot_padding.left + focus_x - hover_time_width / 2
        )
      );

      return left + hover_time_width / 2 - plot_padding.left;
    },
    get hoverLabelWidth() {
      return showHoverTime && hover_time && !brushing ? hover_time_width : 0;
    },
    get hoverTime() {
      return hover_time;
    },
    get hoverPoints() {
      return hover_points;
    },
    get clipId() {
      return clip_id;
    },
    get peeking() {
      return tooltip_peeking;
    },
    get defaults() {
      return { data, x, z, categoryIndex: category_index };
    },
    get annotationGroups() {
      return annotation_groups;
    },
    set annotationGroups(next) {
      annotation_groups = next;
    },
    colorFor: (key: string) => color_by_key.get(key) ?? "gray",
    pointAt,
    isPending,
    xAt,
    xEdges,
    registerMark: marks.register,
    registerBand: bands.register,
    registerMarker: markers.register,
    laneFor: (id: string) => lanes.get(id) ?? { offset: 0, total: 1 },
    declareFormat: (format: (value: number) => string) => {
      axis_format = format;
      return () => {
        axis_format = null;
      };
    },
    reportYLabelWidth: (side: "left" | "right", width: number) => {
      if (y_label_widths[side] !== width) y_label_widths[side] = width;
    },
    get xLabelLeftRoom() {
      return x_label_left_room;
    },
    get bandLeftInset() {
      return band_left_inset;
    },
    reportBandFirstLabelWidth: (width: number) => {
      if (band_first_label_px !== width) band_first_label_px = width;
    }
  });

  /** What a band chart was given that only means something on a time axis. */
  let band_refusals = $derived.by(() => {
    if (!is_band) return [];

    return listBandRefusals({
      timeProps: {
        showBrush,
        onbrush,
        zoomGestures,
        zoomBounds,
        onrange,
        xMin,
        xMax,
        bucketInterval,
        snapTo,
        minResolution,
        currentTime,
        incompleteFrom,
        pendingRanges,
        onhover
      },
      syncKey,
      markTypes: mark_entries.map((entry) => entry.type),
      hasAnnotations: annotation_groups.length > 0
    });
  });

  $effect(() => {
    if (!band_refusals.length) return;

    throw new Error(
      `<ChartCartesian xScale="band"> lays x out as categories, which have no time to select, bucket or share. Remove ${band_refusals.join(", ")}.`
    );
  });

  // Zooming or resetting re-times the plot under a pointer that has not moved, so the reading has to
  // be dropped rather than recomputed. `x_position` is still the pixel from the previous domain, and
  // under the new one it names a different bucket -- frequently one with no data. Recomputing would
  // be worse than stale: on desktop the mouse never moved, and on touch the finger is long gone.
  let last_domain: { start: number; span: number } | undefined;
  $effect(() => {
    const [start, end] = target_x_scale.domain();
    const next = { start: start.getTime(), span: end.getTime() - start.getTime() };

    // Nothing to protect, and nothing trustworthy to seed from: marks register AFTER mount, so the
    // domain here is still the empty-data fallback. Seeding it would make the first real data look
    // like a zoom, arming the guard on every mount and leaving the chart deaf to synced hovers
    // until a local pointer move cleared it.
    if (!times.length) return;

    // Seeded on the first run with data so mounting is not mistaken for a zoom.
    if (!last_domain) {
      last_domain = next;
      return;
    }

    // A moved start or a shrunken span is a zoom or a reset. A span that only grew from the same
    // start is a live series appending a bucket, which must NOT dismiss a tooltip being held.
    const is_zoom = next.start !== last_domain.start || next.span < last_domain.span;

    last_domain = next;

    if (is_zoom) dismissReadingAfterZoom();
  });

  function dismissReadingAfterZoom() {
    tooltip_visible = false;
    is_local_hover = false;
    awaiting_input_after_zoom = true;

    const key = untrack(() => sync_key);

    if (key) {
      clearSyncHover(key, instance_id);
      dismissed_sync_hover = untrack(() => getSyncHover(key));
    }
  }

  /**
   * A range the keys moved keeps their reading, which follows its instant across: the domain is
   * recorded as already seen, so the guard above does not take it for a zoom.
   */
  function keepReadingThroughRangeChange() {
    const [start, end] = target_x_scale.domain();

    last_domain = { start: start.getTime(), span: end.getTime() - start.getTime() };
  }

  // A chart mounted while a peer is hovered measures its width and registers its marks after the
  // sync effect first runs; tracking readiness picks up the peer's cursor then, not on its next move.
  let is_sync_ready = $derived(inner_width > 0 && times.length > 0);

  // Joined per key, so a card handing its charts a new key releases the old timeline.
  $effect(() => {
    const key = sync_key;

    if (!key) return;

    const leave = joinSyncTimeline(key);

    return () => {
      clearSyncHover(key, instance_id);
      leave();
    };
  });

  $effect(() => {
    if (!sync_key) return;

    const hover = getSyncHover(sync_key);
    const is_ready = is_sync_ready;

    untrack(() => {
      if (is_local_hover || (awaiting_input_after_zoom && hover === dismissed_sync_hover)) return;
      if (!hover || !hover.active || !hover.time || hover.writer === instance_id) {
        if (tooltip_visible) tooltip_visible = false;

        return;
      }

      if (!is_ready) return;

      // Validate against the destination domain while the rendered viewport is still animating.
      const target_x = target_x_scale(
        interval ? bucketCenterFor(hover.time, interval, bucket_calendar) : hover.time
      );

      if (target_x < 0 || target_x > inner_width) {
        if (tooltip_visible) tooltip_visible = false;

        return;
      }

      awaiting_input_after_zoom = false;
      remote_hover_time = hover.time;
      prev_x_position = x_position;
      x_position = target_x;
      tooltip_visible = true;
      tooltip_side = hover.side || (x_position < inner_width / 2 ? "right" : "left");
      updateTooltipSide();
    });
  });

  $effect(() => {
    if (!sync_key || !is_local_hover) return;

    const time = hover_time;
    const key = sync_key;
    const side = tooltip_side;

    if (time)
      untrack(() => {
        const published = getSyncHover(key);

        if (
          published?.active &&
          published.writer === instance_id &&
          published.time?.getTime() === time.getTime() &&
          published.side === side
        )
          return;

        setSyncHover(key, instance_id, time, side);
      });
  });

  onMount(() => {
    if (!container) return;

    observer = new ResizeObserver(() => {
      if (container) {
        container_width = container.clientWidth;
        container_height = container.clientHeight;
      }
    });

    observer.observe(container);
  });

  onDestroy(() => {
    observer?.disconnect();
    clearTimeout(tooltip_hint_timer);
  });

  function handleMouseDown(event: MouseEvent) {
    if (!showBrush || !container) return;

    const rect = container.getBoundingClientRect();
    const x = event.clientX - rect.left - plot_padding.left;

    brushing = true;
    brush_x_start = x;
    brush_x_end = x;
  }

  function handleMouseUp() {
    if (!brushing) return;

    brushing = false;

    const min_x = Math.min(brush_x_start, brush_x_end);
    const max_x = Math.max(brush_x_start, brush_x_end);

    if (max_x - min_x < 20) {
      brush_x_start = 0;
      brush_x_end = 0;
      return;
    }

    const domain = x_scale.domain();
    const domain_ms = domain[1].getTime() - domain[0].getTime();
    const raw_start = new Date(domain[0].getTime() + (min_x / inner_width) * domain_ms);
    const raw_end = new Date(domain[0].getTime() + (max_x / inner_width) * domain_ms);

    if (raw_end.getTime() - raw_start.getTime() < 60_000) {
      brush_x_start = 0;
      brush_x_end = 0;
      return;
    }

    // Report whole buckets whenever this chart is drawing buckets, so what the caller hands back as
    // `xMin`/`xMax` covers exactly the rows it will filter to. `snapTo` overrides the detected
    // granularity for a caller that refetches the selection at a finer one.
    const snap_interval = snapTo === undefined ? interval : snapTo;
    const selection = snap_interval
      ? snapSelectionToBuckets(
          raw_start,
          raw_end,
          snap_interval,
          interval ? domain[1] : undefined,
          bucket_calendar
        )
      : { start: raw_start, end: raw_end };

    brush_x_start = 0;
    brush_x_end = 0;

    // A zoomed chart draws its own range, so a drag zooms it there too, whatever the caller does
    // with onbrush: the same selection, a snapped one's last millisecond made its exclusive end.
    if (zoomGestures) {
      const brushed = readBrushedZoomRange(selection, Boolean(snap_interval));

      has_unsettled_zoom = setZoomRange(brushed.start, brushed.end) || has_unsettled_zoom;
      settleZoomRange();
    }

    onbrush?.(selection.start, selection.end);
  }

  /** Where the range is headed, end exclusive: gestures build on it, not on its easing. */
  function readZoomRangeMs() {
    const [start, end] = target_x_scale.domain();

    return [start.getTime(), end.getTime()];
  }

  /** Puts the range at `start`..`end`, inside the limits, and says whether it moved. */
  function setZoomRange(start: number, end: number) {
    const { start_ms, end_ms, min_span, max_span } = zoom_limits;
    const span = Math.min(max_span, Math.max(min_span, end - start));
    const centre = (start + end) / 2;
    const next_start = Math.round(Math.max(start_ms, Math.min(end_ms - span, centre - span / 2)));

    return placeZoomRange(next_start, next_start + Math.round(span));
  }

  /**
   * Scales the range's span by `zoomBy` about `anchorRatio` (0 its left edge, 1 its right), then
   * shifts it by `panBy` of the new span, inside the limits. A zoom stops at the narrowest or
   * widest span rather than turning into its opposite there. Says whether the range moved.
   */
  function moveZoomRange({
    zoomBy = 1,
    anchorRatio = 0.5,
    panBy = 0
  }: {
    zoomBy?: number;
    anchorRatio?: number;
    panBy?: number;
  }) {
    const [start, end] = readZoomRangeMs();
    const next = scaleZoomRange({ start, end }, zoom_limits, { zoomBy, anchorRatio, panBy });

    return placeZoomRange(next.start, next.end);
  }

  function placeZoomRange(start: number, end: number) {
    const [current_start, current_end] = readZoomRangeMs();

    if (start === current_start && end === current_end) return false;

    zoom_range = { start, end };
    return true;
  }

  function reportZoomRange(settled: boolean) {
    const [start, end] = readZoomRangeMs();

    onrange?.(new Date(start), new Date(end), settled);
  }

  /** At most every ZOOM_REPORT_EVERY_MS while the range moves; the settled report follows it. */
  function reportMovingZoomRange() {
    has_unsettled_zoom = true;

    const now = performance.now();

    if (now - last_zoom_report_at < ZOOM_REPORT_EVERY_MS) return;

    last_zoom_report_at = now;
    reportZoomRange(false);
  }

  function scheduleZoomSettle() {
    clearTimeout(zoom_settle_timer);
    zoom_settle_timer = setTimeout(settleZoomRange, ZOOM_SETTLE_AFTER_MS);
  }

  function settleZoomRange() {
    clearTimeout(zoom_settle_timer);
    zoom_settle_timer = undefined;
    applyPendingZoomFrame();

    if (!has_unsettled_zoom) return;

    has_unsettled_zoom = false;
    last_zoom_report_at = -Infinity;
    reportZoomRange(true);
  }

  /** Wheel events come faster than frames, so a frame's worth are added up and applied once. */
  function queueZoomGesture({
    zoomLog = 0,
    anchorRatio,
    panPx = 0
  }: {
    zoomLog?: number;
    anchorRatio?: number;
    panPx?: number;
  }) {
    pending_zoom_gesture.zoom_log += zoomLog;
    pending_zoom_gesture.pan_px += panPx;

    if (anchorRatio !== undefined) pending_zoom_gesture.anchor_ratio = anchorRatio;
    if (!zoom_frame) zoom_frame = requestAnimationFrame(flushZoomGesture);

    scheduleZoomSettle();
  }

  function applyPendingZoomFrame() {
    if (!zoom_frame) return;

    cancelAnimationFrame(zoom_frame);
    flushZoomGesture();
  }

  function flushZoomGesture() {
    zoom_frame = 0;
    takeTouchPinchMove();

    const { zoom_log, anchor_ratio, pan_px } = pending_zoom_gesture;

    pending_zoom_gesture = { zoom_log: 0, anchor_ratio: 0.5, pan_px: 0 };

    const has_moved = moveZoomRange({
      zoomBy: Math.exp(zoom_log),
      anchorRatio: anchor_ratio,
      panBy: inner_width > 0 ? pan_px / inner_width : 0
    });

    if (!has_moved) return;

    // As after a dragged zoom: the reading under a pointer that never moved is let go.
    dismissReadingAfterZoom();
    reportMovingZoomRange();
  }

  /** The pointer's place across the plot, 0 at its left edge and 1 at its right. */
  function readAnchorRatio(client_x: number) {
    if (!container || inner_width <= 0) return 0.5;

    const plot_x = client_x - container.getBoundingClientRect().left - plot_padding.left;

    return Math.max(0, Math.min(1, plot_x / inner_width));
  }

  /**
   * A pinch (a wheel with Control held, which is also how Chromium and Firefox send a trackpad
   * pinch) zooms about the pointer; a sideways swipe or Shift and the wheel pans. Only those are
   * claimed: a vertical scroll is the page's.
   */
  function handleZoomWheel(event: WheelEvent) {
    if (!container || inner_width <= 0) return;

    let unit = 1;

    if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) unit = WHEEL_LINE_PX;
    else if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) unit = inner_width;

    const delta_x = event.deltaX * unit;
    const delta_y = event.deltaY * unit;

    if (event.ctrlKey) {
      // Claimed even mid-Safari-gesture, which carries the zoom itself, so the page never zooms.
      event.preventDefault();

      if (is_safari_gesture) return;

      const capped_delta = Math.max(-ZOOM_WHEEL_MAX_DELTA, Math.min(ZOOM_WHEEL_MAX_DELTA, delta_y));

      queueZoomGesture({
        zoomLog: capped_delta * ZOOM_PER_WHEEL_DELTA,
        anchorRatio: readAnchorRatio(event.clientX)
      });

      return;
    }

    const now = performance.now();
    const is_new_run = now - last_wheel_at > ZOOM_SETTLE_AFTER_MS;

    last_wheel_at = now;

    if (is_new_run) {
      wheel_axis = event.shiftKey || Math.abs(delta_x) > Math.abs(delta_y) ? "x" : "y";
    }

    if (wheel_axis !== "x") return;

    event.preventDefault();
    // Shift turns a mouse wheel sideways; some systems already send it as deltaX.
    queueZoomGesture({ panPx: delta_x || (event.shiftKey ? delta_y : 0) });
  }

  /** Safari's GestureEvent, which no standard type describes. */
  function readGestureEvent(event: Event) {
    const scale = "scale" in event ? event.scale : null;
    const client_x = "clientX" in event ? event.clientX : null;

    if (typeof scale !== "number" || typeof client_x !== "number") return null;

    return { scale, client_x };
  }

  function handleSafariGestureStart(event: Event) {
    event.preventDefault();
    is_safari_gesture = true;
    safari_gesture_scale = 1;
  }

  function handleSafariGestureChange(event: Event) {
    event.preventDefault();

    const gesture = readGestureEvent(event);

    if (!gesture || gesture.scale <= 0) return;

    // Spreading the fingers raises the scale, and the span shrinks by as much.
    const zoom_log = Math.log(safari_gesture_scale / gesture.scale);

    safari_gesture_scale = gesture.scale;

    // iOS reports a touch pinch as these events too, and the touch pointers already apply it.
    if (touch_pointers.size > 1) return;

    queueZoomGesture({ zoomLog: zoom_log, anchorRatio: readAnchorRatio(gesture.client_x) });
  }

  function handleSafariGestureEnd(event: Event) {
    event.preventDefault();
    is_safari_gesture = false;
    safari_gesture_scale = 1;
  }

  /** How far apart the first two fingers are, and where their midpoint is across the page. */
  function measureTouchPinch() {
    const [first, second] = [...touch_pointers.values()];

    if (!first || !second) return null;

    return {
      distance: Math.hypot(second.x - first.x, second.y - first.y),
      mid_x: (first.x + second.x) / 2
    };
  }

  function handleTouchPointerDown(event: PointerEvent) {
    if (event.pointerType !== "touch") return;

    touch_pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    // A third finger changes nothing: the first two make the pinch.
    if (touch_pointers.size !== 2) return;

    // A second finger makes a pinch: the one-finger reading and any range being dragged end as a
    // cancelled touch's do.
    if (!is_touch_pinch) handleTouchCancel();

    is_touch_pinch = true;
    touch_pinch = measureTouchPinch();
  }

  /** The fingers are measured once a frame, when the pinch is applied. */
  function handleTouchPointerMove(event: PointerEvent) {
    if (event.pointerType !== "touch" || !touch_pointers.has(event.pointerId)) return;

    touch_pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (touch_pinch) queueZoomGesture({});
  }

  /**
   * The fingers' move since the last frame: a pinch about where their midpoint was, spreading
   * zooming in, and a pan by as far as the midpoint went, so the instant under the fingers stays
   * under them.
   */
  function takeTouchPinchMove() {
    const previous = touch_pinch;
    const next = measureTouchPinch();

    if (!previous || !next || previous.distance <= 0 || next.distance <= 0) return;

    touch_pinch = next;
    pending_zoom_gesture.zoom_log += Math.log(previous.distance / next.distance);
    pending_zoom_gesture.pan_px += previous.mid_x - next.mid_x;
    pending_zoom_gesture.anchor_ratio = readAnchorRatio(previous.mid_x);
  }

  function handleTouchPointerUp(event: PointerEvent) {
    if (event.pointerType !== "touch" || !touch_pointers.has(event.pointerId)) return;

    const was_pinching = touch_pinch !== null;

    // The move up to the lift is applied before the lifted finger leaves the pinch.
    if (was_pinching) applyPendingZoomFrame();

    touch_pointers.delete(event.pointerId);
    touch_pinch = touch_pointers.size > 1 ? measureTouchPinch() : null;

    if (!touch_pointers.size) is_touch_pinch = false;
    // A lifted finger ends the pinch, which settles now rather than after the quiet spell.
    if (was_pinching && !touch_pinch) settleZoomRange();
  }

  /** Two fingers on the plot are the chart's, so the page neither scrolls nor zooms under them. */
  function holdTwoFingerTouch(event: TouchEvent) {
    if (touch_pointers.size > 1 && event.cancelable) event.preventDefault();
  }

  // Attached only with zoomGestures: without them a chart adds none of these listeners.
  $effect(() => {
    const element = container;

    if (!zoomGestures || is_band || !element) return;

    element.addEventListener("wheel", handleZoomWheel, { passive: false });
    element.addEventListener("gesturestart", handleSafariGestureStart);
    element.addEventListener("gesturechange", handleSafariGestureChange);
    element.addEventListener("gestureend", handleSafariGestureEnd);
    element.addEventListener("pointerdown", handleTouchPointerDown);
    element.addEventListener("pointermove", handleTouchPointerMove);
    element.addEventListener("pointerup", handleTouchPointerUp);
    element.addEventListener("pointercancel", handleTouchPointerUp);
    element.addEventListener("touchmove", holdTwoFingerTouch, { passive: false });

    return () => {
      element.removeEventListener("wheel", handleZoomWheel);
      element.removeEventListener("gesturestart", handleSafariGestureStart);
      element.removeEventListener("gesturechange", handleSafariGestureChange);
      element.removeEventListener("gestureend", handleSafariGestureEnd);
      element.removeEventListener("pointerdown", handleTouchPointerDown);
      element.removeEventListener("pointermove", handleTouchPointerMove);
      element.removeEventListener("pointerup", handleTouchPointerUp);
      element.removeEventListener("pointercancel", handleTouchPointerUp);
      element.removeEventListener("touchmove", holdTwoFingerTouch);
      cancelAnimationFrame(zoom_frame);
      clearTimeout(zoom_settle_timer);
      zoom_frame = 0;
      zoom_settle_timer = undefined;
      // Input queued for the cancelled frame never reaches a later gesture.
      pending_zoom_gesture = { zoom_log: 0, anchor_ratio: 0.5, pan_px: 0 };
      is_safari_gesture = false;
      touch_pointers.clear();
      touch_pinch = null;
      is_touch_pinch = false;
    };
  });

  /**
   * The hint teaches once and then gets out of the way. It retires on the only two signals that
   * mean anything: the reader used the gesture, or ignored it enough times to have decided.
   *
   * `hide` is false when the third exposure retires it, so that exposure still finishes being read
   * rather than vanishing the instant it is counted.
   */
  function retireTooltipHint({ hide = true }: { hide?: boolean } = {}) {
    if (tooltip_hint_retired) return;

    tooltip_hint_retired = true;
    writeHintExposures(TOOLTIP_HINT_MAX_EXPOSURES);

    if (hide) tooltip_hint_visible = false;

    ontooltiphintretire?.();
  }

  /** Restarts the dwell clock. Any pointer movement means the reader is still scanning, not stuck. */
  function scheduleTooltipHint() {
    clearTimeout(tooltip_hint_timer);
    tooltip_hint_visible = false;

    if (!showTooltipHint) return;
    if (
      tooltip_hint_retired &&
      (tooltip_rows.length < TOOLTIP_HINT_REARM_ROWS || tooltip_hint_rearmed)
    )
      return;
    // Nothing to teach without a keyboard, and the shortcut chip hides itself on touch anyway, which
    // would leave the sentence with a hole in the middle of it.
    if (is_touch) return;

    tooltip_hint_timer = setTimeout(() => {
      tooltip_hint_visible = true;

      if (tooltip_hint_retired) {
        tooltip_hint_rearmed = true;
        return;
      }

      tooltip_hint_exposures += 1;
      writeHintExposures(tooltip_hint_exposures);

      if (tooltip_hint_exposures >= TOOLTIP_HINT_MAX_EXPOSURES) retireTooltipHint({ hide: false });
    }, TOOLTIP_HINT_DELAY_MS);
  }

  function cancelTooltipHint() {
    clearTimeout(tooltip_hint_timer);
    tooltip_hint_visible = false;
  }

  /**
   * Bare H, whatever the target. Modifiers are excluded because Cmd+H is Hide Application on macOS
   * and Ctrl+H is a browser binding: claiming those would both break them and leave the flag stuck
   * down as focus left.
   */
  function isPeekChord(event: KeyboardEvent) {
    if (event.key !== "h" && event.key !== "H") return false;

    return !event.metaKey && !event.ctrlKey && !event.altKey;
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape" && brushing) {
      brushing = false;
      brush_x_start = 0;
      brush_x_end = 0;
    }

    if (!isPeekChord(event)) return;
    // The listener is on the WINDOW, so every chart sees every keystroke, including ones going
    // into a filter box. A field owns single keystrokes: the first press types its "h". But a
    // HELD key while this chart is under the cursor is the peek gesture, so key repeats are
    // claimed and swallowed before they flood the field with "hhhh".
    if (isTextInputTarget(event)) {
      if (!tooltip_visible || !event.repeat) return;

      event.preventDefault();
    }

    tooltip_peeking = true;
    // Using it is the strongest possible signal that the hint has done its job.
    retireTooltipHint();
  }

  type KeyboardStep = "previous" | "next" | "first" | "last";

  const KEYBOARD_STEPS: Record<string, KeyboardStep> = {
    ArrowLeft: "previous",
    ArrowRight: "next",
    Home: "first",
    End: "last"
  };

  // With zoomGestures, + (and = beside it, unshifted) zooms in about the centre and - zooms out.
  const KEYBOARD_ZOOMS: Record<string, number> = {
    "+": 1 / ZOOM_KEY_FACTOR,
    "=": 1 / ZOOM_KEY_FACTOR,
    "-": ZOOM_KEY_FACTOR
  };

  let is_steppable = $derived(has_rows && (!is_band || band_categories.length > 0));
  let accessible_label = $derived([label, caption].filter(Boolean).join(", ") || "Chart");

  /**
   * Where a key moves the reading from `from`: the next or previous bucket in view (an empty one
   * too, as the pointer reads it), reading of a continuous series, or category. With nothing read
   * yet, Right starts at the first and Left at the last.
   */
  function findKeyboardStop(
    step: KeyboardStep,
    from: Date | null,
    domain: Date[] = target_x_scale.domain()
  ): Date | null {
    const [start, end] = domain;

    if (interval && !is_band) {
      const first = floorToBucket(start, interval, bucket_calendar);
      const last = floorToBucket(new Date(end.getTime() - 1), interval, bucket_calendar);

      if (last < first) return null;
      if (step === "first" || (step === "next" && !from)) return first;
      if (step === "last" || !from) return last;

      let stop = floorToBucket(new Date(from.getTime() - 1), interval, bucket_calendar);

      if (step === "next") stop = bucketEndFor(from, interval, bucket_calendar);

      return new Date(Math.min(last.getTime(), Math.max(first.getTime(), stop.getTime())));
    }

    const stops = is_band
      ? category_instants
      : times.filter((time) => time >= start && time <= end);

    if (!stops.length) return null;
    if (step === "first" || (step === "next" && !from)) return stops[0];
    if (step === "last" || !from) return stops[stops.length - 1];

    const from_ms = from.getTime();
    const index = stops.findIndex((stop) => stop.getTime() === from_ms);

    if (index < 0) return step === "next" ? stops[0] : stops[stops.length - 1];

    const next_index = step === "next" ? index + 1 : index - 1;

    return stops[Math.min(stops.length - 1, Math.max(0, next_index))];
  }

  /**
   * With zoomGestures an arrow steps on across the whole of the limits, and a stop not wholly in
   * view slides the range until it is, so the view follows the reading a bucket at a time.
   */
  function findPanningKeyboardStop(step: KeyboardStep, from: Date) {
    const { start_ms, end_ms } = zoom_limits;
    const stop = findKeyboardStop(step, from, [new Date(start_ms), new Date(end_ms)]);

    if (!stop) return null;

    let stop_start = stop.getTime();
    let stop_end = stop_start;

    if (interval) {
      stop_start = floorToBucket(stop, interval, bucket_calendar).getTime();
      stop_end = bucketEndFor(stop, interval, bucket_calendar).getTime();
    } else {
      const half_step = smallestTimeStepMs(times) / 2;

      stop_start -= half_step;
      stop_end += half_step;
    }

    const [view_start, view_end] = readZoomRangeMs();
    let shift = 0;

    if (stop_end > view_end) shift = stop_end - view_end;
    else if (stop_start < view_start) shift = stop_start - view_start;

    if (shift && moveZoomRange({ panBy: shift / (view_end - view_start) })) {
      keepReadingThroughRangeChange();
      reportMovingZoomRange();
      scheduleZoomSettle();
    }

    return stop;
  }

  /** - And - zoom about the centre; a reading the keys hold stays while it is still in view. */
  function zoomByKeyboard(zoom_by: number) {
    if (!moveZoomRange({ zoomBy: zoom_by })) return;

    const [start, end] = readZoomRangeMs();
    const reading_ms = keyboard_time?.getTime() ?? NaN;

    if (is_keyboard_reading && tooltip_visible && reading_ms >= start && reading_ms < end) {
      keepReadingThroughRangeChange();
    }

    reportMovingZoomRange();
    scheduleZoomSettle();
  }

  /** The reading moves there as the pointer's would: crosshair, onhover and the card's cursor. */
  function readKeyboardStop(stop: Date) {
    awaiting_input_after_zoom = false;
    keyboard_time = stop;
    is_keyboard_reading = true;
    is_local_hover = true;
    tooltip_visible = true;
    prev_x_position = x_position;
    x_position = xAt(stop);
    tooltip_side = x_position < inner_width / 2 ? "right" : "left";
    updateTooltipSide();
    publishHover();
  }

  // A click focuses the plot too, where the pointer already shows its own reading.
  let is_focus_from_pointer = false;

  /** Focus that is not a click starts on the latest bucket, which marks the focused chart. */
  function readLatestOnFocus() {
    const is_click = is_focus_from_pointer;

    is_focus_from_pointer = false;

    if (is_click || is_local_hover) return;

    const latest = findKeyboardStop("last", null);

    if (latest) readKeyboardStop(latest);
  }

  function letGoOfReading() {
    is_keyboard_reading = false;
    tooltip_visible = false;
    is_local_hover = false;

    if (sync_key) clearSyncHover(sync_key, instance_id);
  }

  function handlePlotKeyDown(event: KeyboardEvent) {
    // A key pressed on a control inside the plot (an annotation badge) is the control's: the reading
    // moves only with focus on the plot, where a screen reader hears it.
    if (event.target !== event.currentTarget) return;

    if (event.key === "Escape") {
      // A drag has its own Escape, on the window, which cancels it.
      if (brushing || !tooltip_visible || !is_local_hover) return;

      // Only the reading lets go: a drawer or dialog around the chart stays open.
      event.preventDefault();
      event.stopPropagation();
      letGoOfReading();
      return;
    }

    const zoom_by = KEYBOARD_ZOOMS[event.key];

    // Shift is allowed: + is a shifted key on most layouts.
    if (zoomGestures && zoom_by && !event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault();
      zoomByKeyboard(zoom_by);
      return;
    }

    const step = KEYBOARD_STEPS[event.key];

    if (!step || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;

    const from = hover_time;
    const stop =
      zoomGestures && from && (step === "previous" || step === "next")
        ? findPanningKeyboardStop(step, from)
        : findKeyboardStop(step, from);

    if (!stop) return;

    event.preventDefault();
    readKeyboardStop(stop);
  }

  // Said once per step, so a screen reader hears each reading the keys move to and none of the
  // ones a pointer passes over.
  let keyboard_announcement = $derived.by(() => {
    if (!is_keyboard_reading || !hover_time) return "";

    const values = readout_rows.map((row) => {
      const value = row.value ?? row.est ?? "no value";

      return row.label ? `${row.label} ${value}` : value;
    });

    return values.length ? `${tooltip_title}: ${values.join(", ")}` : tooltip_title;
  });

  function handleKeyUp(event: KeyboardEvent) {
    // Released regardless of target: the keydown may have been claimed from a text field, and
    // filtering the keyup the same way would leave the peek stuck down.
    if (isPeekChord(event)) tooltip_peeking = false;
  }

  /**
   * A key held while the window loses focus never delivers its keyup, so the tooltip would stay
   * hidden with no way to tell why. Releasing on blur is what makes the gesture self-healing.
   */
  function releasePeek() {
    tooltip_peeking = false;
  }

  function handleMouseMove(event: MouseEvent) {
    if (!container) return;

    awaiting_input_after_zoom = false;
    is_keyboard_reading = false;
    is_local_hover = true;
    // Movement over the plot is itself a hover, so this does not wait for mouseenter. After a zoom
    // dismisses the reading the pointer is usually still inside the chart, and mouseenter will not
    // fire again until it leaves and comes back.
    tooltip_visible = true;

    const rect = container.getBoundingClientRect();

    prev_x_position = x_position;
    x_position = Math.max(0, Math.min(inner_width, event.clientX - rect.left - plot_padding.left));

    if (brushing) brush_x_end = x_position;

    scheduleTooltipHint();
    updateTooltipSide();
    publishHover();
  }

  function publishHover() {
    if (sync_key && is_local_hover && hover_time) {
      setSyncHover(sync_key, instance_id, hover_time, tooltip_side);
    }
  }

  /**
   * Touch input, mirroring the pointer path rather than being a reduced version of it.
   *
   * A finger does the same two things a pointer does at once: it moves the crosshair so values can
   * be read, and while showBrush is on it drags out a range that commits to a zoom on release. A
   * tap is a zero-width drag and falls under the same minimum-width guard in handleMouseUp, so it
   * reads a value without ever zooming.
   */
  function readTouchPosition(event: TouchEvent) {
    const touch = event.touches[0] ?? event.changedTouches[0];

    if (!touch || !container) return;

    const rect = container.getBoundingClientRect();

    prev_x_position = x_position;
    x_position = Math.max(0, Math.min(inner_width, touch.clientX - rect.left - plot_padding.left));
  }

  /**
   * A touch is not claimed until the gesture says which axis it is on.
   *
   * A chart is usually the tallest thing on a phone screen, so most touches that land on it are the
   * page being scrolled. Nothing visible happens until the finger has moved far enough to be read
   * as horizontal, which is the only gesture that belongs to the chart.
   */
  let touch_origin: { x: number; y: number } | null = null;
  let touch_axis: "undecided" | "horizontal" | "vertical" = "undecided";

  function handleTouchStart(event: TouchEvent) {
    // A pinch (only zoomGestures starts one) holds the one-finger reading off until every finger
    // has lifted, so lifting back to one finger starts no reading, pan or brush.
    if (!container || is_touch_pinch) return;

    const touch = event.touches[0];

    if (!touch) return;

    touch_origin = { x: touch.clientX, y: touch.clientY };
    touch_axis = "undecided";
  }

  function handleTouchMove(event: TouchEvent) {
    if (!container || !touch_origin) return;
    if (touch_axis === "vertical") return;

    const touch = event.touches[0];

    if (!touch) return;

    if (touch_axis === "undecided") {
      const dx = Math.abs(touch.clientX - touch_origin.x);
      const dy = Math.abs(touch.clientY - touch_origin.y);

      // Below the slop the gesture has not committed to anything yet, so neither does the chart.
      if (Math.max(dx, dy) < TOUCH_GESTURE_SLOP_PX) return;

      touch_axis = dx > dy ? "horizontal" : "vertical";

      if (touch_axis === "vertical") return;

      // Horizontal: adopt the gesture. The range starts where the finger first landed, not where it
      // crossed the slop, so the selection matches what the reader thinks they drew.
      const rect = container.getBoundingClientRect();
      const origin_x = Math.max(
        0,
        Math.min(inner_width, touch_origin.x - rect.left - plot_padding.left)
      );

      awaiting_input_after_zoom = false;
      is_keyboard_reading = false;
      tooltip_visible = true;
      is_local_hover = true;
      x_position = origin_x;
      prev_x_position = origin_x;
      tooltip_side = origin_x < inner_width / 2 ? "right" : "left";

      if (showBrush) {
        brushing = true;
        brush_x_start = origin_x;
        brush_x_end = origin_x;
      }
    }

    readTouchPosition(event);

    if (brushing) brush_x_end = x_position;

    updateTooltipSide();
    publishHover();
  }

  /**
   * A gesture that never committed to an axis was a tap, which reads a value where it landed. A
   * horizontal drag commits its range as a zoom. Either way the reading survives the lift, because
   * on a phone the finger covers the very point being read.
   */
  function handleTouchEnd(event: TouchEvent) {
    if (touch_axis === "horizontal") {
      if (brushing) handleMouseUp();
    } else if (touch_axis === "undecided" && touch_origin && container) {
      awaiting_input_after_zoom = false;
      is_keyboard_reading = false;
      tooltip_visible = true;
      is_local_hover = true;
      readTouchPosition(event);
      prev_x_position = x_position;
      tooltip_side = x_position < inner_width / 2 ? "right" : "left";
      updateTooltipSide();
      publishHover();
    }

    touch_origin = null;
    touch_axis = "undecided";
  }

  /** A scroll takes the gesture away mid-drag, so drop the pending range instead of zooming. */
  function handleTouchCancel() {
    touch_origin = null;
    touch_axis = "undecided";
    brushing = false;
    brush_x_start = 0;
    brush_x_end = 0;
    hideTouchHover();
  }

  function hideTouchHover() {
    is_keyboard_reading = false;
    tooltip_visible = false;
    is_local_hover = false;

    if (sync_key) clearSyncHover(sync_key, instance_id);
  }

  function handleWindowTouchStart(event: TouchEvent) {
    if (!tooltip_visible || !container) return;

    const target = event.target;

    if (target instanceof Node && container.contains(target)) return;

    hideTouchHover();
  }

  /**
   * Which side of the crosshair the tooltip sits on, measured against its REAL width and sticky
   * about it: it only flips when the current side stops fitting AND the pointer is moving that way,
   * so the tooltip does not strobe across the crosshair at the midpoint.
   */
  function updateTooltipSide() {
    if (tooltip_width > 0) cached_tooltip_width = tooltip_width;

    const tw = cached_tooltip_width;
    const left_space = x_position;
    const right_space = inner_width - x_position;
    const moving_right = x_position > prev_x_position;
    const moving_left = x_position < prev_x_position;

    const fits_left = left_space >= tw + TOOLTIP_GAP;
    const fits_right = right_space >= tw + TOOLTIP_GAP;

    let new_side = tooltip_side;

    if (moving_right && fits_left) new_side = "left";
    else if (moving_left && fits_right) new_side = "right";
    else if ((new_side === "left" && fits_left) || (new_side === "right" && fits_right)) {
      // Current side still fits and the pointer is not pushing against it: stay put.
    } else if (fits_right) new_side = "right";
    else if (fits_left) new_side = "left";
    else new_side = "center";

    tooltip_side = new_side;
  }

  $effect(() => {
    if (tooltip_width > 0) {
      cached_tooltip_width = tooltip_width;
      untrack(updateTooltipSide);
    }
  });

  function getTooltipStyle() {
    if (!showTooltip) return "display: none;";

    // Anchored on the pixel of the instant being REPORTED, not on the local cursor. A synced chart
    // has no local pointer, so `x_position` alone parked the peer's tooltip wherever its own cursor
    // last was, describing a crosshair somewhere else entirely.
    const anchor = hover_time ? focus_x : x_position;

    const anchor_x = plot_padding.left + anchor;
    let transform;

    if (tooltip_side === "left") transform = `translateX(calc(-100% - ${TOOLTIP_GAP}px))`;
    else if (tooltip_side === "right") transform = `translateX(${TOOLTIP_GAP}px)`;
    else
      transform = resolveCenteredTooltipTranslate({
        anchorX: anchor_x,
        containerWidth: container_width
      });

    const transition = motionEnabled(() => motion) ? "transform 150ms ease-out" : "none";

    return `top: 8px; left: ${anchor_x}px; transform: ${transform}; transition: ${transition};`;
  }

  /**
   * A trend folds into the row of the series it was fitted to, as a second column. Listing it as a
   * series of its own asked the reader to compare "p99" against "p99 trend" as different measures.
   */
  let tooltip_rows = $derived.by(() => {
    const derived: Map<string, ChartHoverPoint> = new Map();

    for (const entry of hover_points) {
      // Presence, not truthiness: an ungrouped metric's series key is the empty string, and
      // a falsy check would strand its trend as a standalone row instead of folding it.
      if (entry.derivedFrom != null) derived.set(entry.derivedFrom, entry);
    }

    return hover_points
      .filter((entry) => entry.derivedFrom == null)
      .map((entry) => {
        const trend_entry = derived.get(entry.key);
        const side = axis_by_key.get(entry.key) ?? "left";
        const trend = trend_entry?.point.y ?? null;
        // The line's own value is visible on the chart; what the cell can ADD is this bucket's
        // distance from it: above the trajectory or below it, and by how much.
        const residual =
          trend !== null && typeof entry.point.y === "number" ? entry.point.y - trend : null;

        const band = findBandBounds(entry.key, entry.point.x);
        const cells = entry.inProgress
          ? inProgressCells(entry.point, fillBandBounds(entry.projection, band), side)
          : projectedCells(fillBandBounds(entry.point, band) ?? entry.point, side);

        // Rounded before formatting: a regression evaluated at a bucket lands on a full-precision
        // float, and `584.8380000000001` beside an integer reading is more precision than the model
        // has. `toPrecision` leaves small fractional metrics intact.
        // A forecast row's estimate has no trend to sit against, and printing n/a there reads
        // as a defect rather than an absence: the cell stays empty.
        let trend_text = "n/a";

        if (residual !== null) {
          trend_text = `${residual < 0 ? "-" : "+"}${formatDelta(Math.abs(residual), entry.point.y, side)}`;
        } else if (cells) {
          trend_text = "";
        } else if (trend !== null) {
          trend_text = formatValue(roundFitted(trend), side);
        }

        return {
          label: resolveShownLabel(seriesLabels, entry.key),
          value: cells && !entry.inProgress ? null : formatReading(entry.point, side),
          inProgress: entry.point.y !== null && !entry.point.projected && isPending(entry.point),
          lo: cells?.lo ?? null,
          est: cells?.est ?? null,
          hi: cells?.hi ?? null,
          has_range: cells?.has_range ?? false,
          trend: trend_text,
          trend_sign: residual === null ? null : residual >= 0,
          trend_summary: describeTrendVerdict(trend_entry?.verdict ?? null, side),
          projected: Boolean(entry.point.projected),
          // The warning belongs to the ESTIMATE: a fully measured bucket of the same series has
          // nothing fitted in it, so its rows stay clean.
          warn: Boolean(entry.warn && cells),
          color: entry.color
        };
      });
  });

  /**
   * A formatter rounds, and a percentage rounds a tiny value UP rather than to zero, so a value it
   * prints the same as a tenth of itself has lost its magnitude and is not worth stating.
   */
  function formatMagnitude(value: number, side: "left" | "right") {
    const shown = formatValue(roundFitted(value), side);

    return shown === formatValue(roundFitted(value / 10), side) ? null : shown;
  }

  function describeTrendVerdict(verdict: TrendVerdict | null, side: "left" | "right") {
    if (!verdict) return null;
    if (verdict.direction === "flat") return "roughly flat";
    if (verdict.direction === "unclear") return "no clear direction";

    const direction = verdict.direction === "up" ? "growing" : "shrinking";
    const per_bucket = formatMagnitude(Math.abs(verdict.rate), side);

    if (per_bucket) return `${direction} about ${per_bucket} per ${interval ?? "bucket"}`;

    const across_range = formatMagnitude(Math.abs(verdict.change), side);

    if (across_range) return `${direction} about ${across_range} over this range`;

    return direction;
  }

  /**
   * A delta printed beside its value stays in the VALUE's tier: `225M` beside `+674K` forces a unit
   * conversion mid-read, where `+0.67M` compares at a glance. Only compact unitless formatting
   * re-tiers per number; everything else already matches.
   */
  function formatDelta(delta: number, reference: number | null, side: "left" | "right") {
    if (!compact || (side === "right" ? rightUnits : units))
      return formatValue(roundFitted(delta), side);

    const magnitude = Math.abs(reference ?? 0);
    let tier: { scale: number; suffix: string } | null = null;

    if (magnitude >= 1e9) tier = { scale: 1e9, suffix: "B" };
    else if (magnitude >= 1e6) tier = { scale: 1e6, suffix: "M" };
    else if (magnitude >= 1e3) tier = { scale: 1e3, suffix: "K" };

    if (!tier || delta >= magnitude) return formatValue(roundFitted(delta), side);

    return `${Number((delta / tier.scale).toPrecision(2))}${tier.suffix}`;
  }

  /**
   * Fitted numbers carry model precision, not measurement precision: whole numbers from ten up, two
   * significant figures below, so a landing reads as an estimate beside the measured value.
   */
  function roundFitted(value: number) {
    return Math.abs(value) >= 10 ? Math.round(value) : Number(value.toPrecision(2));
  }

  /**
   * The in-progress bucket's estimate cells: the fitted landing as a chip riding the track from the
   * measured pace (the interval's clamped floor) to the ceiling. A landing at or below what is
   * already recorded says nothing and is dropped: for an additive bucket it is impossible, and
   * printing "100, landing 98" reads as a broken forecast.
   */
  function inProgressCells(
    point: ChartPoint,
    projection: ChartPoint | null | undefined,
    side: "left" | "right"
  ) {
    if (!projection || projection.y === null) return null;
    if (typeof point.y === "number" && projection.y <= point.y) return null;

    const hi =
      typeof projection.hi === "number" && typeof point.y === "number" && projection.hi > point.y
        ? projection.hi
        : null;

    return {
      est: formatValue(roundFitted(projection.y), side),
      lo: null,
      hi: hi === null ? null : formatValue(roundFitted(hi), side),
      has_range: hi !== null
    };
  }

  /**
   * The row a `<ChartUncertainty>` draws at `time` for the series `key`: from the band labeled with
   * that series, or an unlabeled band when the chart holds one projection and it is this one.
   * Matched by where the band draws the row, so a band and a projection bucketed alike always
   * meet.
   */
  function findBandRow(key: string, time: Date) {
    const projection_keys = mark_entries
      .filter((entry) => entry.type === "projection")
      .flatMap((entry) => entry.series.map((series) => series.key));

    let band = band_entries.find((entry) => entry.label === key);

    if (!band && projection_keys.length === 1 && projection_keys[0] === key) {
      const unlabeled = band_entries.filter((entry) => entry.label === undefined);

      if (unlabeled.length === 1) band = unlabeled[0];
    }

    if (!band) return null;

    const position = xAt(time);

    return band.rows.find((one) => Math.abs(xAt(one.x) - position) < 0.5) ?? null;
  }

  function findBandBounds(key: string, time: Date) {
    const row = findBandRow(key, time);

    if (!row || typeof row.lo !== "number" || typeof row.hi !== "number") return null;

    return { lo: row.lo, hi: row.hi };
  }

  /** A projected band row as a reading of `key`: its estimate, with its bounds. */
  function readBandPoint(key: string, time: Date): ChartPoint | null {
    const row = findBandRow(key, time);

    if (!row?.projected || typeof row.expected !== "number") return null;

    return { x: row.x, y: row.expected, row, projected: true, lo: row.lo, hi: row.hi };
  }

  /** The point with the band's bounds where it has none of its own; its own always win. */
  function fillBandBounds(
    point: ChartPoint | null | undefined,
    band: { lo: number; hi: number } | null
  ) {
    if (!point || !band) return point;
    if (typeof point.lo === "number" || typeof point.hi === "number") return point;

    return { ...point, lo: band.lo, hi: band.hi };
  }

  /**
   * A fully projected row's cells: the estimate, with its interval bounds feeding the min and max
   * columns.
   */
  function projectedCells(point: ChartPoint, side: "left" | "right") {
    if (!point.projected || point.y === null) return null;

    const lo = typeof point.lo === "number" && point.lo <= point.y ? point.lo : null;
    const hi = typeof point.hi === "number" && point.hi >= point.y ? point.hi : null;

    return {
      est: formatValue(roundFitted(point.y), side),
      lo: lo === null ? null : formatValue(roundFitted(lo), side),
      hi: hi === null ? null : formatValue(roundFitted(hi), side),
      has_range: lo !== null && hi !== null && hi > lo
    };
  }

  let show_trends = $derived(hover_points.some((entry) => entry.derivedFrom != null));

  let tooltip_title = $derived.by(() => {
    if (!hover_time) return "";
    if (is_band) return band_category_labels[hover_time.getTime()] ?? "";
    // A bucket is named by the calendar span it covers: "June 2026", not the instant "6/1/2026" that
    // happens to start it.
    if (interval) {
      return formatBucket(
        hover_time,
        interval,
        bucketTooltipFormat(interval),
        timezone,
        bucket_calendar
      );
    }

    const tz = timezone === "utc" ? "UTC" : undefined;
    const step_ms = instant_unit_ms;

    if (step_ms >= DAY_MS) {
      // A calendar date renders in UTC in both toggle modes rather than rolling back a day in a
      // western zone; an instant shown to the day keeps the chart's zone.
      return hover_time.toLocaleDateString("en-US", {
        timeZone: are_calendar_dates ? "UTC" : tz,
        year: "numeric",
        month: "short",
        day: "numeric"
      });
    }

    // Written the way bucketed charts title theirs: "Nov 5, 2026, 10:55 PM".
    const opts: Intl.DateTimeFormatOptions = { timeZone: tz, year: "numeric", month: "short", day: "numeric", hour: "numeric" }; // prettier-ignore

    if (step_ms < HOUR_MS) opts.minute = "2-digit";
    if (step_ms < MINUTE_MS) opts.second = "2-digit";

    return hover_time.toLocaleString("en-US", opts);
  });

  $effect(() => {
    const owner = group;

    if (!owner) return;

    return owner.register({
      id: instance_id,
      kind: "cartesian",
      get domain() {
        return reported_domain;
      },
      get rows() {
        return tooltip_rows;
      },
      get showsTrends() {
        return show_trends;
      },
      get paletteSize() {
        return palette_size;
      },
      get rightGutter() {
        return right_gutter;
      },
      get leftGutter() {
        return left_gutter;
      }
    });
  });

  // The plot under the pointer hosts its card's readout; the others keep their crosshair only.
  $effect(() => {
    const owner = group;

    if (!owner || !is_local_hover) return;

    untrack(() => owner.claimHost(instance_id));
    return () => owner.releaseHost(instance_id);
  });

  let readout_rows = $derived(group ? group.rows : tooltip_rows);
  let is_trend_readout_shown = $derived(group ? group.showsTrends : show_trends);
</script>

<svelte:window
  onkeydown={handleKeyDown}
  onkeyup={handleKeyUp}
  onblur={releasePeek}
  ontouchstart={handleWindowTouchStart}
/>

{#if label || caption}<ChartLabel class="mb-1" {label} {caption} />{/if}

<!--
  The keyboard reads the plot as the pointer does: it takes focus, the arrow keys step the reading,
  and a live region says each one. An application, so a screen reader hands it the arrow keys,
  which Svelte counts as not interactive. Focus draws no ring: the reading it starts on shows where
  it is.
-->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
  class="js-tglow-chart chart-surface relative w-full cursor-crosshair touch-pan-y select-none focus:outline-hidden {height} {classes}"
  bind:this={container}
  role={is_steppable ? "application" : "presentation"}
  tabindex={is_steppable ? 0 : undefined}
  aria-label={is_steppable ? accessible_label : undefined}
  aria-roledescription={is_steppable ? "chart" : undefined}
  onkeydown={handlePlotKeyDown}
  onpointerdown={(event) => {
    // A press on a control inside the plot (an annotation badge, which keeps focus where it was)
    // never focuses the plot, so it must not count as the click a later focus came from.
    const target = event.target instanceof Element ? event.target : null;
    const control = target?.closest("button, a[href]");

    if (control && container?.contains(control)) return;

    is_focus_from_pointer = true;
  }}
  onfocus={readLatestOnFocus}
  onblur={() => {
    is_focus_from_pointer = false;

    // The window going to the back keeps the place, which focus comes back to.
    if (is_keyboard_reading && document.hasFocus()) letGoOfReading();
  }}
  onmousemove={handleMouseMove}
  onmousedown={handleMouseDown}
  onmouseup={handleMouseUp}
  ontouchstart={handleTouchStart}
  ontouchmove={handleTouchMove}
  ontouchend={handleTouchEnd}
  ontouchcancel={handleTouchCancel}
  onmouseenter={(event) => {
    awaiting_input_after_zoom = false;
    is_keyboard_reading = false;
    tooltip_visible = true;
    is_local_hover = true;

    if (!container) return;

    const rect = container.getBoundingClientRect();

    x_position = event.clientX - rect.left - plot_padding.left;
    prev_x_position = x_position;
    tooltip_side = x_position < inner_width / 2 ? "right" : "left";
  }}
  onmouseleave={() => {
    is_keyboard_reading = false;
    tooltip_visible = false;
    is_local_hover = false;
    cancelTooltipHint();

    if (brushing) handleMouseUp();
    if (sync_key) clearSyncHover(sync_key, instance_id);
  }}
>
  <div class="sr-only" aria-live="polite" aria-atomic="true" data-chart-announcement>
    {keyboard_announcement}
  </div>

  {#if inner_width > 0 && inner_height > 0}
    <svg width={container_width} height={container_height} style="overflow: visible;">
      <defs>
        <clipPath id={clip_id}>
          <rect x="0" y="0" width={inner_width} height={inner_height} />
        </clipPath>
      </defs>

      <g transform="translate({plot_padding.left}, {plot_padding.top})">
        {@render children?.()}

        <!--
          A locked axis says so. Clipping alone is silent, and a reader cannot tell a series that
          plateaued from one running off the top of a domain somebody pinned.
        -->
        {#if overflow.above}
          <rect
            class="fill-primary"
            opacity="0.35"
            x="0"
            y="0"
            width={inner_width}
            height={OVERFLOW_BAND_PX}
          />
          <!-- prettier-ignore -->
        {/if}
        {#if overflow.below}
          <rect class="fill-primary" opacity="0.35" x="0" y={inner_height - OVERFLOW_BAND_PX} width={inner_width} height={OVERFLOW_BAND_PX} /> <!-- prettier-ignore -->
        {/if}

        {#if hover_time && !brushing}
          {#if has_columns}
            <rect
              x={focus_x - (hover_span[1] - hover_span[0]) / 2}
              y="0"
              width={hover_span[1] - hover_span[0]}
              height={inner_height}
              class="fill-gray-alpha-100"
              pointer-events="none"
              data-chart-hover="band"
            />
          {:else}
            <line
              x1={focus_x}
              x2={focus_x}
              y1="0"
              y2={inner_height}
              stroke="var(--color-gray-600)"
              stroke-width="1"
              data-chart-hover="line"
            />
          {/if}
        {/if}
      </g>
    </svg>

    <!-- With no rows, the plot says so over its axes, as ChartPreview does. -->
    {#if !is_steppable}
      <div
        class="pointer-events-none absolute flex items-center justify-center"
        style="left: {plot_padding.left}px; top: {plot_padding.top}px; width: {inner_width}px; height: {inner_height}px;"
        data-chart-empty
      >
        <p class="text-xs text-gray-600">No data</p>
      </div>
    {/if}

    {#if showHoverTime && hover_time && !brushing}
      <!--
        Level with the axis dates, which sit on a baseline 14px below the axis whatever the
        --ui-scale, while the chip's date sits a scaled distance below its own top: 12px less
        0.96em puts the two baselines together at every scale. Pinned to the axis instead, the chip
        shrank upward with the scale and rode above the dates. A normal line height leaves no
        leading for the browser to split unevenly at some sizes, so py-px is the whole of the room
        above and below the words. It is set in the dates' own font with fixed-width digits; a
        monospace date sat higher and spaced its letters differently. gray-900 reads stronger than
        the axis dates' gray-700 in light and dark alike (gray-800 is the dimmer of the two in dark).
        It never wraps: its width is read rounded to a whole pixel, so the edge can leave it a
        fraction of a pixel less room than its words need, and a wrapped chip is narrower, which
        keeps it against the edge and wrapped.
      -->
      <div
        class="pointer-events-none absolute z-20 rounded-sm border border-gray-alpha-200 bg-background-100 px-1.5 py-px text-xs leading-[normal] whitespace-nowrap text-gray-900 tabular-nums"
        bind:offsetWidth={hover_time_width}
        style:left={`${Math.max(0, Math.min(container_width - hover_time_width, plot_padding.left + focus_x - hover_time_width / 2))}px`}
        style:top={`calc(${plot_padding.top + inner_height + 12}px - 0.96em)`}
        data-chart-hover-time
      >
        {hover_axis_label}
      </div>
    {/if}

    {#each annotationBadges as badge (`${badge.group.id}-${badge.x1_px}`)}
      <AnnotationBadge
        annotations={badge.items}
        onselect={badge.group.onannotationselect}
        isOngoing={badge.isOngoing}
        class="{BG_COLORS[
          badge.color
        ]} absolute z-30 flex h-5 items-center justify-center rounded-md ring-1 ring-white"
        style="left: {plot_padding.left + badge.x1_px}px; top: 0; width: {badge.width_px}px;"
      >
        {#if badge.group.badgeIcon}
          {#if badge.width_px >= 16}
            {@const Icon = badge.group.badgeIcon}
            <Icon size={16} class="shrink-0 text-gray-1000" aria-hidden="true" />
          {/if}
        {:else if badge.width_px > 10}
          <small class="truncate px-1 text-center font-mono text-xs text-white">
            {badge.group.badge?.(badge.items) || badge.count}
          </small>
        {/if}
      </AnnotationBadge>
    {/each}

    {#each marker_entries as marker (marker.id)}
      <MarkerOverlay
        {marker}
        x={xAt(marker.x)}
        y={(marker.axis === "right" ? y_right_scale : y_scale)(marker.y)}
        left={plot_padding.left}
        top={plot_padding.top}
        width={inner_width}
      />
    {/each}

    <!--
      Hidden while a range is being dragged. Mid-brush the tooltip reports whichever single bucket
      the cursor is passing over, which is not what the reader is choosing, and it sits over the
      selection they are trying to see the edges of. It returns on release.
    -->
    <!-- The crosshair deliberately survives a peek: the reader wants what is UNDER the panel, not
         to lose their place on the axis. -->
    {#if tooltip_visible && is_readout_host && !tooltip_peeking && !brushing && readout_rows.length}
      <div
        class="pointer-events-none absolute z-50 rounded-sm bg-background-100 text-sm whitespace-nowrap text-gray-1000 shadow-lg"
        style={getTooltipStyle()}
      >
        <TooltipFrame {motion} onresize={(width) => (tooltip_width = width)}>
          <ChartTooltip
            {motion}
            showTrends={is_trend_readout_shown}
            showHint={tooltip_hint_visible}
            timestamp={tooltip_title}
            data={readout_rows}
          />
        </TooltipFrame>
      </div>
    {/if}

    {#if brushing && Math.abs(brush_x_end - brush_x_start) > 2}
      <div
        data-chart-selection
        class="pointer-events-none absolute bg-primary opacity-20"
        style="left: {plot_padding.left +
          brush_left}px; top: {plot_padding.top}px; width: {brush_right -
          brush_left}px; height: {inner_height}px;"
      ></div>
      <div
        class="pointer-events-none absolute w-0.5 bg-primary"
        style="left: {plot_padding.left +
          brush_left}px; top: {plot_padding.top}px; height: {inner_height}px;"
      ></div>
      <div
        class="pointer-events-none absolute w-0.5 bg-primary"
        style="left: {plot_padding.left +
          brush_right}px; top: {plot_padding.top}px; height: {inner_height}px;"
      ></div>
    {/if}
  {/if}
</div>

<style>
  /*
   * Tailwind's select-none sets user-select, which iOS Safari does not act on for SVG text. These
   * are the properties it does honour: without them a double tap inside the plot starts growing a
   * word selection off an axis label, and a long press raises the copy/lookup callout, both of them
   * fighting the drag the chart is trying to read.
   */
  .chart-surface {
    -webkit-user-select: none;
    user-select: none;
    -webkit-touch-callout: none;
  }

  .chart-surface :global(svg text) {
    -webkit-user-select: none;
    user-select: none;
  }
</style>
