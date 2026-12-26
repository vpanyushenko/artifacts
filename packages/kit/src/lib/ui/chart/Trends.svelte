<script lang="ts">
  import { TREND_COLORS } from "#lib/utils/colors.js";
  import type { Color } from "#lib/utils/types.d.ts";
  import { curveCatmullRom, curveLinear, line } from "d3-shape";
  import type { Line } from "d3-shape";
  import { bucketEndFor } from "./buckets.js";
  import { defaultSeriesLabel, resolveChannels, resolveMark, stackSeries } from "./channels.js";
  import type { Channel, ChartPoint } from "./channels.js";
  import { getChartContext } from "./context.svelte.js";
  import { resolveTrendVerdict } from "./trendVerdict.js";
  import type { TrendVerdict } from "./trendVerdict.js";

  /**
   * A trend overlay. Its own `data` IS the trend, drawn as given; without it the mark fits a
   * least-squares line over the container's rows. Registers as a series derived from the one it
   * belongs to, which pairs it by colour and folds it into that series' tooltip row.
   */
  type Props = {
    data?: any[];
    x?: Channel;
    y: Channel;
    z?: Channel;
    label?: string;
    color?: Color | string | Record<string, string>;
    fit?: boolean;
    stack?: boolean;
    extend?: number;
    curve?: "linear" | "smooth";
    /**
     * Each series' `resolveTrendVerdict` over its measured buckets, by series key. Supplied
     * predictions need one passed; a fitted trend computes its own.
     */
    verdicts?: Record<string, TrendVerdict | null>;
    /** Plots against the right-hand y axis, which the chart adds for a second unit. */
    axis?: "left" | "right";
  };

  let { data, x, y, z, label, color, fit, stack = false, extend = 0, curve = "smooth", verdicts = {}, axis = "left" }: Props = $props(); // prettier-ignore

  let should_fit = $derived(fit ?? data === undefined);

  const ctx = getChartContext();
  let y_scale = $derived(axis === "right" ? ctx.yRightScale : ctx.yScale);
  const id = $props.id();

  let channels = $derived(resolveChannels({ data, x, z, defaults: ctx.defaults }));

  // Named after the series it is fitted to, so `derivedFrom` finds a real source and the trend
  // inherits that series' colour. A fixed "trend" default made every trend on a multi-series chart
  // one series called "trend".
  let resolved_label = $derived(label ?? defaultSeriesLabel(y));

  // `downsample: false` because this FITS rather than draws. Binning is a rendering optimisation;
  // letting it reach the regression means crossing the 10k threshold silently changes the slope,
  // since a small final bin holding one spike is averaged and then weighted like a full one.
  let source = $derived(
    resolveMark({ data: channels.data, x: channels.x, y, z: channels.z, label: resolved_label, color, seriesOrder: ctx.seriesOrder, downsample: false }) // prettier-ignore
  );

  /**
   * Ordinary least squares per series, in EPOCH MILLISECONDS.
   *
   * Regressing against the row index instead would be subtly wrong for irregular data: a series
   * with a three-hour gap in the middle would weight the points either side of it as though they
   * were adjacent, tilting the line toward whichever side happens to be denser.
   *
   * Gaps are skipped rather than treated as zero, for the same reason they are everywhere else.
   */
  let trends = $derived.by(() =>
    source.series.flatMap((one) => {
      // Supplied predictions ARE the trend: drawn as given, gaps preserved, nothing fitted. A model
      // the caller ran server-side is not something to re-derive from its own output.
      if (!should_fit) {
        if (!one.points.some((point) => point.y !== null)) return [];

        return [
          {
            key: one.key,
            color: one.color,
            points: one.points,
            path: one.points,
            verdict: verdicts[one.key] ?? null
          }
        ];
      }

      const all_measured = one.points.filter((point) => point.y !== null);
      // A leading run of zeros is "no data yet", not a measurement: fitting through it drags the
      // line toward a floor the series never visited, and the drawn line would span silence.
      const first_signal = all_measured.findIndex((point) => point.y !== 0);
      const points = first_signal > 0 ? all_measured.slice(first_signal) : all_measured;

      if (points.length < 2) return [];

      // Centred on the mean so the sums stay small: raw epoch millis squared overflows the precision
      // that matters, and the fit visibly drifts.
      const mean_x = points.reduce((sum, p) => sum + p.x.getTime(), 0) / points.length;
      const mean_y = points.reduce((sum, p) => sum + (p.y ?? 0), 0) / points.length;

      let covariance = 0;
      let variance = 0;

      for (const point of points) {
        const dx = point.x.getTime() - mean_x;

        covariance += dx * ((point.y ?? 0) - mean_y);
        variance += dx * dx;
      }

      // A vertical series has no slope to fit; draw its mean rather than dividing by zero.
      const slope = variance === 0 ? 0 : covariance / variance;
      const at = (ms: number) => mean_y + slope * (ms - mean_x);

      const first = points[0].x.getTime();
      const last = points[points.length - 1].x.getTime();
      const span = last - first;

      // Calendar buckets extend by a WHOLE NUMBER of buckets, not by a fraction of the elapsed
      // milliseconds: two monthly points span 28 days, so a millisecond horizon lands on Mar 29 and
      // the next real bucket (Apr 1) falls outside it, drawing no extension at all.
      const step = points.length > 1 ? span / (points.length - 1) : 0;
      const forecast: Date[] = [];

      if (source.interval) {
        let next = new Date(last);
        const buckets = Math.round((points.length - 1) * extend);

        for (let i = 0; i < buckets; i++) {
          next = bucketEndFor(next, source.interval, ctx.bucketCalendar);
          forecast.push(next);
        }
      } else {
        const horizon = last + span * extend;

        for (let ms = last + step; step > 0 && ms <= horizon; ms += step) {
          forecast.push(new Date(ms));
        }
      }

      const end = forecast.length ? forecast[forecast.length - 1].getTime() : last;

      // Sampled at every source timestamp INCLUDING gaps: the gap is excluded from the fit but the
      // dashed line still crosses that bucket, and without a point there the tooltip reports the
      // trend as `n/a` under a line the reader can see.
      const fitted = one.points
        .filter((point) => point.x.getTime() >= points[0].x.getTime())
        .map((point) => ({
          x: point.x,
          y: at(point.x.getTime()),
          row: point.row
        }));

      // Sampled at the source's own cadence rather than as one distant endpoint: the x axis labels
      // real buckets, and a lone point out in the extension leaves that stretch unlabelled.
      for (const time of forecast) {
        fitted.push({ x: time, y: at(time.getTime()), row: null });
      }

      return [
        {
          key: one.key,
          color: one.color,
          verdict: verdicts[one.key] ?? resolveTrendVerdict({ points, interval: source.interval }),
          points: fitted,
          // A fit is a straight line, so two points draw it however many it was sampled at.
          path: [
            { x: new Date(first), y: at(first), row: null },
            { x: new Date(end), y: at(end), row: null }
          ]
        }
      ];
    })
  );

  /**
   * Stacked trends ride their own series' band, or the line sits inside a neighbour's fill. Only
   * the DRAWN path stacks; registered points stay raw so the tooltip reports a predicted value
   * rather than a cumulative total.
   */
  let drawn = $derived.by(() => {
    if (!stack) return trends.map((trend) => ({ key: trend.key, path: trend.path }));

    const bands = stackSeries(trends.map((trend) => ({ key: trend.key, points: trend.path })));

    return bands.map((band) => ({
      key: band.key,
      path: band.points.map((point) => {
        let y: number | null = point.y1;

        if (point.y === null) y = null;
        else if (point.y < 0) y = point.y0;

        return { ...point, y };
      })
    }));
  });

  const entry = {
    get axis() {
      return axis;
    },
    id,
    type: "trend",
    get series() {
      return trends.map((trend) => ({
        key: `${trend.key} trend`,
        // Names the series this was fitted to, so the container paints the trend in that series'
        // colour and folds its reading into that series' tooltip row. A pinned colour still wins,
        // which is the only thing a standalone trend with no source series has to go on.
        derivedFrom: trend.key,
        color: trend.color,
        verdict: trend.verdict,
        points: trend.points
      }));
    },
    get extent() {
      // Measured off the DRAWN path, so a stacked trend's axis covers the top of its band rather
      // than the raw value sitting far below it. Accumulated rather than spread into `Math.min`,
      // which throws on supplied prediction arrays past the engine's argument limit.
      let lo = Infinity;
      let hi = -Infinity;

      for (const trend of drawn) {
        for (const point of trend.path) {
          if (point.y === null) continue;
          if (point.y < lo) lo = point.y;
          if (point.y > hi) hi = point.y;
        }
      }

      if (!Number.isFinite(lo)) return null;

      return [lo, hi] as [number, number];
    },
    get downsampled() {
      return false;
    }
  };

  $effect(() => ctx.registerMark(entry));

  let curve_fn = $derived(curve === "linear" ? curveLinear : curveCatmullRom);

  function pathFor(trend: (typeof drawn)[number]) {
    const generator: Line<ChartPoint> = line();

    return (
      generator
        // A null prediction — a model undefined before its reference date — breaks the dashed path
        // instead of rendering a fabricated zero segment.
        .defined((point: ChartPoint) => point.y !== null)
        .x((point) => ctx.xAt(point.x))
        .y((point) => y_scale(point.y ?? 0))
        .curve(curve_fn)(trend.path)
    );
  }
</script>

<!-- Holding H is "let me see the data": the overlay steps aside with the tooltip. -->
<g clip-path="url(#{ctx.clipId})" class="transition-opacity" opacity={ctx.peeking ? 0 : 1}>
  {#each drawn as trend (trend.key)}
    <!-- The 800 shade at full opacity: the series' own 500 dimmed reads as a faded copy of the
         line, and on a pale series it disappears into the gridlines. -->
    <path
      class="fill-none stroke-2 {TREND_COLORS[ctx.colorFor(`${trend.key} trend`)]}"
      stroke-dasharray="5 4"
      d={pathFor(trend)}
    ></path>
  {/each}
</g>
