<script lang="ts">
  import { timeFormat, utcFormat } from "d3-time-format";
  import { onDestroy } from "svelte";
  import {
    selectBandTicks,
    X_CHAR_PX,
    X_LABEL_GAP_PX,
    X_MAX_BUCKET_TICKS,
    X_MAX_TICKS,
    X_MIN_TICKS
  } from "./axis.js";
  import { formatBucket, selectBucketTicks } from "./buckets.js";
  import { getChartContext } from "./context.svelte.js";

  type Props = {
    ticks?: number;
    grid?: boolean;
    /**
     * Whether a sparse series is labelled at its points' own times. Off, as by default, the axis
     * labels round times only (the hour, the day), so its labels stay put as a point taken now
     * moves.
     */
    showPointTimes?: boolean;
  };

  let { ticks, grid = true, showPointTimes = false }: Props = $props();

  const ctx = getChartContext();

  // How many ticks fit depends on how WIDE the labels are, not just on the container: "Aug 10, 11
  // AM" renders around 76px where "2 PM" is 30. Shared with the container, which rounds a continuous
  // domain against the same tick count.
  const MAX_TICKS = X_MAX_TICKS;
  const MIN_TICKS = X_MIN_TICKS;
  const CHAR_PX = X_CHAR_PX;
  const LABEL_GAP_PX = X_LABEL_GAP_PX;

  /**
   * A band axis names categories rather than instants: the labelled positions, thinned by the same
   * fit test, with `ticks` capping how many. Null on a time axis.
   */
  let band_ticks = $derived(
    ctx.xScaleType === "band"
      ? selectBandTicks({
          categories: ctx.categories,
          width: ctx.width - ctx.bandLeftInset,
          maxTicks: ticks
        })
      : null
  );

  // The first category's label as drawn, which a narrow band chart's slots move over for.
  $effect(() => {
    if (ctx.xScaleType !== "band") return;

    ctx.reportBandFirstLabelWidth(ctx.categories.length ? measureLabel(ctx.categories[0]) : 0);
  });

  onDestroy(() => ctx.reportBandFirstLabelWidth(0));

  /**
   * Bucket axes tick the calendar across the whole domain, not the rows. A stretch with no rows is
   * still drawn at full width, so ticks picked among the rows crowded around whatever data there
   * was and left the silent stretch unlabelled.
   */
  let bucket_selection = $derived(
    ctx.interval && ctx.width
      ? selectBucketTicks({
          domain: ctx.xScale.domain(),
          interval: ctx.interval,
          timezone: ctx.timezone,
          calendar: ctx.bucketCalendar,
          width: ctx.width,
          xAt: ctx.xAt,
          maxTicks: ticks ?? X_MAX_BUCKET_TICKS,
          edgeSpacePx: { left: ctx.xLabelLeftRoom, right: ctx.padding.right },
          measure: measureLabel
        })
      : null
  );

  /**
   * The WIDEST label a continuous axis will render, measured at both ends of the domain because one
   * format emits labels of different lengths: a six-hour axis opens on "Aug 9, 6 PM" and renders
   * "Aug 10, 12 AM" two ticks later, and the short one alone said the pitch was comfortable while
   * the labels it actually drew touched.
   */
  let label_width = $derived.by(() => {
    const domain = ctx.xScale.domain();

    if (!domain.length) return 4 * CHAR_PX;

    const first = getFormatFn(probe_step_ms)(domain[0]);
    const last = getFormatFn(probe_step_ms)(domain[domain.length - 1]);

    return Math.max(first.length, last.length, 4) * CHAR_PX;
  });

  let desired = $derived.by(() => {
    if (ticks) return ticks;
    if (!ctx.width) return MAX_TICKS;

    return Math.max(
      MIN_TICKS,
      Math.min(MAX_TICKS, Math.floor(ctx.width / (label_width + LABEL_GAP_PX)))
    );
  });

  let tick_vals = $derived.by(() => {
    if (!ctx.width) return [];
    if (ctx.interval) return bucket_selection?.ticks ?? [];

    // With showPointTimes, sparse data gets labelled at its OWN timestamps, so the axis never names an
    // instant no measurement sits at. Gated at `<= desired` rather than a couple over: labelling every point of
    // a 7-point series in a 332px card overflowed it, and an unevenly thinned subset of raw
    // timestamps reads worse on a continuous axis than d3's round ones.
    if (showPointTimes && ctx.times.length > 0 && ctx.times.length <= desired) {
      const data_span = ctx.times[ctx.times.length - 1].getTime() - ctx.times[0].getTime();
      const domain = ctx.xScale.domain();
      const domain_span = domain[1].getTime() - domain[0].getTime();

      if (domain_span === 0 || data_span >= domain_span * 0.5) return ctx.times;
    }

    // d3 treats a count as a hint and rounds to a nice interval, so its set can overshoot the ask.
    // Asking for less does not help: its ladder is coarse enough to skip a rung, so a 400-day axis
    // would drop from 5 labels straight to 1. Halving cannot drift — the tick set is uniform in
    // time once its two-day step is evened out, and the scale is linear in time, so every other
    // tick stays evenly spaced in pixels.
    let picked = spaceDayTicksEvenly(ctx.xScale.ticks(desired));

    while (picked.length > MIN_TICKS && !fitsAtPitch(picked)) {
      picked = picked.filter((_tick, index) => index % 2 === 0);
    }

    return picked;
  });

  /**
   * D3 counts a two-day step from each month's 1st, so after a 31st the next tick lands one day
   * later and the two labels collide. Counted from a fixed day instead, the ticks stay two days
   * apart across a month's end, and moving the range never moves the days they land on.
   */
  function spaceDayTicksEvenly(candidates: Date[]) {
    function countLocalDays(date: Date) {
      return Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
    }

    const days = candidates.map(countLocalDays);
    const gaps = days.slice(1).map((day, index) => day - days[index]);
    const is_two_day_step =
      gaps.includes(2) &&
      gaps.every((gap) => gap === 1 || gap === 2) &&
      candidates.every((tick) => tick.getTime() === new Date(tick).setHours(0, 0, 0, 0));

    if (!is_two_day_step) return candidates;

    const [start, end] = ctx.xScale.domain();
    const ticks: Date[] = [];
    let day = new Date(start.getFullYear(), start.getMonth(), start.getDate());

    if (day < start) day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);

    while (day <= end) {
      if (countLocalDays(day) % 2 === 0) ticks.push(day);

      day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
    }

    return ticks;
  }

  /**
   * Whether a tick set leaves room for its labels, measured from where the ticks LAND: three nice
   * days inside a seven-day domain occupy half the width, so counting them misjudges the pitch.
   */
  function fitsAtPitch(candidates: Date[]) {
    if (candidates.length < 2) return true;

    // Measured against the labels THIS set renders, not the MAX_TICKS probe, which describes a
    // coarser format and under-measures until five day-labels collide in a 320px card.
    const format = getFormatFn(tickStepMs(candidates));
    const widest =
      candidates.reduce((widest, tick) => Math.max(widest, format(tick).length), 4) * CHAR_PX;

    const span = ctx.xScale(candidates[candidates.length - 1]) - ctx.xScale(candidates[0]);

    return span / (candidates.length - 1) >= widest + LABEL_GAP_PX;
  }

  /** Smallest spacing in a tick set, which is what the label format has to distinguish. */
  function tickStepMs(ticks: Date[]) {
    if (ticks.length < 2) {
      const domain = ctx.xScale?.domain?.();

      if (!domain?.length) return 0;

      return domain[1].getTime() - domain[0].getTime();
    }

    let step = Infinity;

    for (let i = 1; i < ticks.length; i++) {
      step = Math.min(step, ticks[i].getTime() - ticks[i - 1].getTime());
    }

    return step;
  }

  /** @param step_ms Spacing between the labels this will format */
  function getFormatFn(step_ms: number): (tick: Date) => string {
    return (tick: Date) => {
      const domain = ctx.xScale.domain();
      const start = domain[0];
      const end = domain[1];
      const utc = ctx.timezone === "utc";
      const suffix = utc ? " UTC" : "";
      // Honor the toggle for time-of-day; utcFormat renders UTC directly (no manual offset math).
      const fmt = utc ? utcFormat : timeFormat;

      const same_day = utc
        ? start.getUTCFullYear() === end.getUTCFullYear() &&
          start.getUTCMonth() === end.getUTCMonth() &&
          start.getUTCDate() === end.getUTCDate()
        : start.getFullYear() === end.getFullYear() &&
          start.getMonth() === end.getMonth() &&
          start.getDate() === end.getDate();

      // A domain that crosses a year boundary cannot label by month and day alone: a fifteen-month
      // window prints "Jul 1" twice, once for each year, and the two are indistinguishable.
      const same_year = start.getUTCFullYear() === end.getUTCFullYear();

      const MINUTE = 1000 * 60;
      const HOUR = MINUTE * 60;
      const DAY = HOUR * 24;

      // Each rung names the unit the labels are spaced by. A label that omits the unit its own
      // spacing moves in cannot tell two ticks apart, which is how a twelve-hourly axis printed the
      // same date on consecutive labels.
      if (step_ms < MINUTE * 5) return fmt(`%-I:%M:%S %p${suffix}`)(tick);
      if (step_ms < HOUR) {
        return same_day ? fmt(`%-I:%M %p${suffix}`)(tick) : fmt(`%b %-d, %-I:%M %p${suffix}`)(tick);
      }

      if (step_ms < DAY) {
        return same_day ? fmt(`%-I %p${suffix}`)(tick) : fmt(`%b %-d, %-I %p${suffix}`)(tick);
      }

      // A continuous axis ticks at the viewer's midnights (bucket axes are labelled by `label`), so a
      // whole-day step names the viewer's day; read in UTC, Tokyo's ticks each named the day before.
      if (same_year) return fmt(`%b %-d${suffix}`)(tick);

      // Across years the day stops carrying information at this spacing: a monthly tick is named by
      // its month, and the year is the part that tells two of them apart.
      return fmt(step_ms >= DAY * 28 ? `%b %Y${suffix}` : `%b %-d, %Y${suffix}`)(tick);
    };
  }

  // Probed at MAX_TICKS rather than read back off the real tick set: the count is chosen from a
  // width this label decides, so reading it back would close the loop.
  let probe_step_ms = $derived(tickStepMs(ctx.xScale.ticks(MAX_TICKS)));

  function label(tick: Date) {
    if (ctx.interval && bucket_selection) {
      return formatBucket(
        tick,
        ctx.interval,
        bucket_selection.format,
        ctx.timezone,
        ctx.bucketCalendar
      );
    }

    return getFormatFn(tickStepMs(tick_vals))(tick);
  }

  // Labels are measured in the axis's own font, read from the first label drawn once the page's
  // fonts have loaded; until then each character counts as CHAR_PX.
  let axis_element: SVGGElement | undefined = $state();
  let label_font = $state("");
  let label_canvas: CanvasRenderingContext2D | null = null;
  let has_labels = $derived(Boolean(band_ticks?.length || tick_vals.length));

  $effect(() => {
    const sample = has_labels ? axis_element?.querySelector("text") : null;

    if (!sample) return;

    const style = getComputedStyle(sample);
    const font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    let is_current = true;

    document.fonts.ready.then(() => {
      if (is_current) label_font = font;
    });

    return () => {
      is_current = false;
    };
  });

  function measureLabel(text: string) {
    if (!label_font) return text.length * CHAR_PX;

    label_canvas ??= document.createElement("canvas").getContext("2d");

    if (!label_canvas) return text.length * CHAR_PX;

    label_canvas.font = label_font;

    return label_canvas.measureText(text).width;
  }

  /**
   * The ticks whose centred label fits inside the chart, its gutters included, and clear of the y
   * axis's labels on the left. A label is never pulled inward to fit: that slid it half a label
   * toward its neighbour, and the last two collided. A chosen range (`xMin`, `xMax`) is the case
   * that needs it, since the axis is not padded past its ends and a round tick can sit on the edge.
   * Bucketed ticks were placed by `selectBucketTicks`.
   */
  let shown_ticks = $derived.by(() => {
    if (ctx.interval) return tick_vals;

    const kept = tick_vals.filter((tick) => {
      const x = ctx.xScale(tick);
      const half = measureLabel(label(tick)) / 2;

      return x - half >= -ctx.xLabelLeftRoom && x + half <= ctx.width + ctx.padding.right;
    });

    if (kept.length || !tick_vals.length) return kept;

    // A chart too narrow for any label keeps the tick nearest its middle, so its axis still reads.
    const middle = ctx.width / 2;

    return [
      tick_vals.reduce((nearest, tick) =>
        Math.abs(ctx.xScale(tick) - middle) < Math.abs(ctx.xScale(nearest) - middle)
          ? tick
          : nearest
      )
    ];
  });
</script>

{#snippet tickMark(x: number, text: string)}
  <g transform="translate({x}, 0)">
    {#if grid}
      <!--
        Vertical gridlines, matching the horizontal ones the y axis draws. They share the label's
        anchor rather than sitting on the bucket boundary: a gridline marks WHICH bucket the label
        belongs to, and drawing it on the boundary leaves it half a bucket adrift from its own
        label and visibly contradicts the hover crosshair.
      -->
      <line class="stroke-gray-500" stroke-dasharray="2" x1="0" x2="0" y1="0" y2={ctx.height} />
    {/if}
    <!-- Always centred on its tick; a tick whose label would leave the chart is not drawn. -->
    <text
      opacity={ctx.hoverLabelWidth > 0 &&
      Math.abs(x - ctx.hoverLabelX) < (ctx.hoverLabelWidth + text.length * CHAR_PX) / 2
        ? 0
        : 1}
      class="fill-gray-700 text-xs"
      x="0"
      y={ctx.height + 14}
      text-anchor="middle"
    >
      {text}
    </text>
  </g>
{/snippet}

<g class="x-axis" bind:this={axis_element}>
  {#if band_ticks}
    {#each band_ticks as position (position)}
      {@render tickMark(ctx.xAt(new Date(position)), ctx.categories[position])}
    {/each}
  {:else}
    {#each shown_ticks as tick (tick.getTime())}
      {const x = $derived(ctx.interval ? ctx.xAt(tick) : ctx.xScale(tick))}
      {@render tickMark(x, label(tick))}
    {/each}
  {/if}
</g>
