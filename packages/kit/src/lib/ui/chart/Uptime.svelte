<script lang="ts">
  import { getColor } from "#lib/utils/colors.js";
  import type { Color } from "#lib/utils/types.d.ts";
  import { onDestroy, onMount, untrack } from "svelte";
  import {
    bucketEndFor,
    detectBucketInterval,
    enumerateBuckets,
    floorToBucket,
    isCalendarDateInterval
  } from "./buckets.js";
  import { createCellTooltip } from "./cellTooltip.svelte.js";
  import { normalizeRows } from "./channels.js";
  import type { UptimeChartProps } from "./chart.js";
  import { getChartGroup, resolveChartSyncKey } from "./group.svelte.js";
  import ChartLabel from "./Label.svelte";
  import { createChartSpring } from "./motion.svelte.js";
  import { PLOT_PADDING } from "./plotPadding.js";
  import { isBucketPending } from "./progress.js";
  import { createBucketClock } from "./progress.svelte.js";
  import SoFarPattern from "./SoFarPattern.svelte";
  import { clearSyncHover, getSyncHover, joinSyncTimeline, setSyncHover } from "./sync.svelte.js";
  import UncoveredPattern from "./UncoveredPattern.svelte";
  import { addUnits } from "./units.js";
  import { classifyUptimePriority } from "./uptimeRules.js";

  let {
    motion = "smooth",
    data = [],
    x,
    y,
    z,
    rules = [],
    color = "green",
    units = "",
    label = "",
    caption = "",
    showTooltip = true,
    syncKey,
    timezone = "local",
    interval = null,
    currentTime,
    incompleteFrom,
    pendingRanges,
    range = null,
    series,
    align = "strip",
    oncellclick,
    class: classes = "",
    cellGap = 2
  }: UptimeChartProps = $props();

  const component_id = $props.id();
  const pattern_id = `${component_id}-uptime-pending`;
  const uncovered_pattern_id = `${component_id}-uptime-uncovered`;

  const card_group = getChartGroup();
  let sync_key = $derived(resolveChartSyncKey(syncKey, card_group));
  let group = $derived(syncKey === undefined ? card_group : null);
  let is_plot_aligned = $derived(align === "plot");

  const STRIP_HEIGHT = 32;
  const LABEL_HEIGHT = 18;
  // Readable floor: below this the strip merges adjacent buckets instead of shrinking
  // cells into unreadable slivers (mirrors Calendar's MIN_CELL_SIZE).
  const MIN_CELL_WIDTH = 6;
  const TOOLTIP_GAP = 8;

  type UptimeCell = {
    date: Date;
    end_date: Date | null;
    range_end: Date | null;
    member_count: number;
    value: number | null;
    empty: boolean;
    /**
     * Four kinds of nothing, which is the point of the strip: `no_data` covered the window but had
     * no value, `uncovered` means nothing ever reported on it and `future` means it has not
     * happened yet (both only reachable with `range`), and `pending` on any cell means still
     * filling.
     */
    state: "classified" | "intensity" | "no_data" | "uncovered" | "future";
    color: Color;
    opacity: number;
    pending: boolean;
  };

  let hover_time: Date | null = $state(null);
  // Generous overflow allowance: the strip sits at the top of its container by design, so
  // the tooltip floats above it (into the card's header padding) rather than covering cells.
  const tooltip = createCellTooltip(TOOLTIP_GAP, 96, () => "off");
  let container = $state<HTMLDivElement>();
  let container_width = $state(0);
  let observer: ResizeObserver | undefined;

  onMount(() => {
    if (container) {
      container_width = container.clientWidth;
      observer = new ResizeObserver(() => {
        if (container) container_width = container.clientWidth;
      });

      observer.observe(container);
    }
  });

  onDestroy(() => observer?.disconnect());

  let rows = $derived(normalizeRows({ data, x, y, z }));

  let resolved_series = $derived(series || [...new Set(rows.map((d) => d.z))][0] || "");

  let series_data = $derived(
    rows.filter((d) => !d.z || d.z === resolved_series).sort((a, b) => a.x.getTime() - b.x.getTime()) // prettier-ignore
  );

  // Span inference is only the last-resort fallback for irregular instants (no declared
  // interval and none detectable); calendar-aligned data always resolves an interval.
  let bucket_span_ms = $derived(
    series_data.length > 1 ? series_data[1].x.getTime() - series_data[0].x.getTime() : 0
  );

  // The declared aggregation interval wins; otherwise detect it from the timestamps
  // themselves (buckets.js) — calendar-aligned starts identify their own granularity.
  let resolved_interval = $derived(interval ?? detectBucketInterval(series_data.map((d) => d.x)));

  // `range` needs a resolved interval: without one there is no bucket grid to fill against, so the
  // strip falls back to its data rather than inventing a spacing.
  let filtered_data = $derived.by(() => {
    if (!range?.start || !range?.end || !resolved_interval) return series_data;

    const by_bucket = new Map(
      series_data.map((row) => [floorToBucket(row.x, resolved_interval).getTime(), row])
    );

    const domain = enumerateBuckets(range.start, range.end, resolved_interval);

    if (!domain.length) return series_data;

    return domain.map(
      (start) =>
        by_bucket.get(start.getTime()) ?? {
          x: start,
          y: null,
          z: resolved_series,
          empty: true,
          is_uncovered: true
        }
    );
  });

  let bucket_ends: (Date | null)[] = $derived(
    filtered_data.map((row, index) =>
      resolved_interval
        ? bucketEndFor(row.x, resolved_interval)
        : (filtered_data[index + 1]?.x ??
          (bucket_span_ms > 0 ? new Date(row.x.getTime() + bucket_span_ms) : null))
    )
  );

  let pending_boundaries = $derived(
    resolved_interval
      ? []
      : filtered_data.flatMap((row, index) => {
          const end = bucket_ends[index];

          return end ? [row.x, end] : [row.x];
        })
  );
  const clock = createBucketClock(() => ({
    interval: resolved_interval,
    currentTime,
    boundaries: pending_boundaries
  }));

  // Mobile friendliness: when the container can't fit every bucket at a readable width,
  // merge adjacent buckets by the smallest integer factor that fits. Classification runs
  // on the ORIGINAL buckets and the worst state wins, so an incident can never be
  // averaged away by quiet neighbors; the intensity ribbon averages instead.
  // Aligned to a plot, the strip only owns the plot's inner width between its gutters.
  let strip_width = $derived(
    is_plot_aligned
      ? Math.max(
          0,
          container_width -
            (group?.leftGutter ?? PLOT_PADDING.left) -
            (group?.rightGutter ?? PLOT_PADDING.right)
        )
      : container_width
  );

  let merge_factor = $derived.by(() => {
    const n = filtered_data.length;

    if (!n || !strip_width) return 1;

    const max_cells = Math.max(1, Math.floor((strip_width + cellGap) / (MIN_CELL_WIDTH + cellGap)));

    return n <= max_cells ? 1 : Math.ceil(n / max_cells);
  });

  /** The span the strip's own buckets cover, from the first bucket's start to the last one's end. */
  let own_domain = $derived.by((): [Date, Date] | null => {
    if (!filtered_data.length) return null;

    const first = filtered_data[0].x;
    const last_end =
      bucket_ends[bucket_ends.length - 1] ?? filtered_data[filtered_data.length - 1].x;

    return first < last_end ? [first, last_end] : null;
  });

  let cells: UptimeCell[] = $derived.by(() => {
    const f = merge_factor;
    const classified = rules.length > 0;

    const merged: Omit<UptimeCell, "opacity">[] = [];

    for (let i = 0; i < filtered_data.length; i += f) {
      const members = filtered_data.slice(i, i + f);
      const date = members[0].x;
      const end_date = members.length > 1 ? members[members.length - 1].x : null;
      const range_end = bucket_ends[Math.min(i + f, filtered_data.length) - 1] ?? null;
      const present = members.filter(
        (member) => !member.empty && typeof member.y === "number" && Number.isFinite(member.y)
      );

      const pending = members.some((member, offset) => {
        const end = bucket_ends[i + offset];

        return (
          end !== null &&
          member.x <= clock.current &&
          isBucketPending({
            start: member.x,
            end,
            currentTime: clock.current,
            incompleteFrom,
            pendingRanges
          })
        );
      });

      if (!present.length) {
        // A merged cell is only absence-of-coverage when EVERY member it swallowed was: one real
        // observation inside the group means the window was covered, and calling it uncovered would
        // hide the observation. Same reason the classified branch below lets the worst member win.
        // Processing the caller reported still wins: a missing bucket inside it is filling, not
        // abandoned.
        const is_uncovered = !pending && members.every((member) => member.is_uncovered);
        const is_future = Boolean(range) && date > clock.current;
        let state: UptimeCell["state"] = "no_data";

        if (is_future) state = "future";
        else if (is_uncovered) state = "uncovered";

        merged.push({
          date,
          end_date,
          range_end,
          member_count: members.length,
          pending: state === "no_data" ? pending : false,
          value: null,
          empty: true,
          state,
          color: "gray"
        });

        continue;
      }

      let value;
      let cell_color;

      if (classified) {
        // Worst member wins: the one matching the highest-priority (lowest index) rule.
        let worst = present[0];
        let worst_priority = Infinity;

        for (const m of present) {
          const priority = classifyUptimePriority(m.y, rules);

          if (priority < worst_priority) {
            worst_priority = priority;
            worst = m;
          }
        }

        value = worst.y;
        cell_color = worst_priority >= rules.length ? "gray" : getColor(rules[worst_priority].color, 0); // prettier-ignore
      } else {
        value = present.reduce((sum, m) => sum + m.y, 0) / present.length;
        cell_color = getColor(color, 0);
      }

      merged.push({
        date,
        end_date,
        range_end,
        member_count: members.length,
        pending,
        value,
        empty: false,
        state: classified ? "classified" : "intensity",
        color: cell_color
      });
    }

    // Normalize intensity against the merged values so averaging doesn't flatten the scale.
    let max_value = 1;

    for (const c of merged) {
      if (c.state === "intensity" && c.value !== null && c.value > max_value) max_value = c.value;
    }

    return merged.map((c) => {
      // Uncovered and future carry their meaning in their own fill (a hatch, a flat track), so
      // dimming them to 0.35 like a no-data cell would only make two deliberate marks look faded.
      if (c.state === "uncovered" || c.state === "future") return { ...c, opacity: 1 };
      if (c.value === null) return { ...c, opacity: 0.35 };
      if (c.state === "classified") return { ...c, opacity: 0.9 };

      return { ...c, opacity: c.value <= 0 ? 0.15 : 0.15 + (c.value / max_value) * 0.75 };
    });
  });

  // The strip always spans its container: a status strip that stops two thirds of the way across
  // reads as missing data rather than as a design choice. Below MIN_CELL_WIDTH the merge factor has
  // already reduced the cell count, so this only ever widens.
  let cell_width = $derived.by(() => {
    if (!cells.length || !container_width) return MIN_CELL_WIDTH;

    const available = container_width - (cells.length - 1) * cellGap;

    return Math.max(MIN_CELL_WIDTH, available / cells.length);
  });

  let plot_domain = $derived(group?.domain ?? own_domain);

  /**
   * Where each cell is drawn. A strip lays its cells out evenly; aligned to a plot, each cell spans
   * its bucket's real time on the plot's range, so gaps and a forecast's future stay empty.
   */
  let boxes = $derived.by(() => {
    if (!is_plot_aligned || !plot_domain) {
      return cells.map((_, index) => ({ x: index * (cell_width + cellGap), width: cell_width }));
    }

    const start = plot_domain[0].getTime();
    const span = plot_domain[1].getTime() - start || 1;
    const plot_left = group?.leftGutter ?? PLOT_PADDING.left;
    const xOf = (time: Date) => plot_left + ((time.getTime() - start) / span) * strip_width;

    return cells.map((cell) => {
      const left = xOf(cell.date);
      const right = cell.range_end ? xOf(cell.range_end) : left + MIN_CELL_WIDTH;

      return { x: left + cellGap / 2, width: Math.max(1, right - left - cellGap) };
    });
  });

  let svg_width = $derived.by(() => {
    let width = 0;

    if (is_plot_aligned) width = container_width;
    else if (cells.length) width = cells.length * cell_width + (cells.length - 1) * cellGap;

    return width;
  });
  let svg_height = $derived(is_plot_aligned ? STRIP_HEIGHT : STRIP_HEIGHT + LABEL_HEIGHT);

  function formatDate(date: Date): string {
    // (a) Day, week and month buckets are UTC calendar dates, so they render in UTC regardless of
    // the timezone prop — a behind-UTC zone would otherwise roll every label back a day. Standing
    // repo rule: calendar-date buckets render UTC in both toggle modes.
    if (isCalendarDateInterval(resolved_interval)) {
      return date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC"
      });
    }

    // (b) Hour/minute buckets are aligned instants, so they follow the chart's timezone toggle.
    if (resolved_interval === "minute" || resolved_interval === "hour") {
      return date.toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        ...(timezone === "utc" ? { timeZone: "UTC" } : {})
      });
    }

    // (c) No resolved interval: irregular instants with no calendar alignment. Render the full local
    // instant (date and time) honoring the timezone toggle — never UTC-pinned, never date-only,
    // since there is no calendar bucket to anchor a date-only label to.
    return date.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      ...(timezone === "utc" ? { timeZone: "UTC" } : {})
    });
  }

  let hover_index = $derived.by(() => {
    if (!hover_time) return -1;

    const time = hover_time.getTime();
    const index = filtered_data.findIndex((row, i) => {
      const end = bucket_ends[i];

      return end ? time >= row.x.getTime() && time < end.getTime() : time === row.x.getTime();
    });

    return index < 0 ? -1 : Math.floor(index / merge_factor);
  });

  $effect(() => {
    const hover = sync_key ? getSyncHover(sync_key) : null;
    const time = hover?.active ? hover.time : null;

    untrack(() => {
      hover_time = time;
    });
  });

  $effect(() => {
    const key = sync_key;

    if (!key) return;

    const leave = joinSyncTimeline(key);

    return () => {
      clearSyncHover(key, component_id);
      leave();
    };
  });

  let hover_cell: UptimeCell | null = $derived(
    hover_index >= 0 ? (cells[hover_index] ?? null) : null
  );

  let target_anchor_x = $derived.by(() => {
    const box = boxes[hover_index];

    return box ? box.x + box.width / 2 : 0;
  });

  function formatValue(value: number) {
    return units
      ? addUnits(value, units, { exact: true })?.formatted
      : value.toLocaleString("en-US", { maximumSignificantDigits: 17 });
  }

  // In a card with plots, the plot hosts one readout for every chart and this strip adds its row,
  // naming its empty windows the way its own tooltip does.
  let readout_value = $derived.by(() => {
    if (!hover_cell) return "";
    if (hover_cell.state === "uncovered") return "Not checked";
    if (hover_cell.state === "future") return "Not yet";

    return hover_cell.value === null ? "No data" : formatValue(hover_cell.value);
  });
  let readout_rows = $derived(
    hover_cell
      ? [{ label: resolved_series || "Uptime", value: readout_value, color: hover_cell.color }]
      : []
  );
  let is_own_tooltip_shown = $derived(showTooltip && !group?.hasCartesian);

  $effect(() => {
    const owner = group;

    if (!owner) return;

    return owner.register({
      id: component_id,
      kind: "uptime",
      // A strip lays its cells out evenly, so only one aligned to the plots has a range to add.
      get domain() {
        return is_plot_aligned ? own_domain : null;
      },
      get rows() {
        return readout_rows;
      },
      showsTrends: false,
      paletteSize: 0,
      rightGutter: PLOT_PADDING.right,
      leftGutter: PLOT_PADDING.left
    });
  });

  const cursor = createChartSpring(
    () => target_anchor_x,
    () => motion,
    { reset: () => hover_index >= 0 }
  );
  let anchor_x = $derived(cursor.current);

  $effect(() => {
    const anchor = anchor_x;
    const width = container_width;

    if (hover_index >= 0) untrack(() => tooltip.update(anchor, width));
  });

  function hitTestCell(event: MouseEvent) {
    if (!container || !cells.length) return -1;

    const rect = container.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    // Only the strip itself is a cell target — not the date-label row under it.
    if (y < 0 || y > STRIP_HEIGHT) return -1;

    return boxes.findIndex(
      (box) => x >= box.x - cellGap / 2 && x < box.x + box.width + cellGap / 2
    );
  }

  function handleMouseMove(event: MouseEvent) {
    const cell = cells[hitTestCell(event)];

    if (!cell) {
      handleMouseLeave();
      return;
    }

    hover_time = cell.date;

    if (sync_key) setSyncHover(sync_key, component_id, cell.date);
  }

  function handleMouseLeave() {
    if (sync_key) clearSyncHover(sync_key, component_id);
    else hover_time = null;
  }

  function handleClick(event: MouseEvent) {
    const cell = cells[hitTestCell(event)];

    if (!cell) return;

    hover_time = cell.date;
    oncellclick?.(cell.date, cell.value, resolved_series, cell.range_end ?? undefined);
  }

  function getCellFill(cell: UptimeCell, is_nonhealthy: boolean) {
    let fill: string | undefined = `var(--color-${cell.color}-500)`;

    if (cell.state === "future") fill = undefined;
    else if (cell.state === "uncovered") fill = `url(#${uncovered_pattern_id})`;
    else if (cell.pending && !is_nonhealthy) fill = `url(#${pattern_id})`;

    return fill;
  }
</script>

<div class="relative select-none {classes}">
  {#if label || caption}<ChartLabel class="mb-2" {label} {caption} />{/if}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <div
    class="relative {oncellclick ? 'cursor-pointer' : 'cursor-crosshair'}"
    bind:this={container}
    role="presentation"
    onmousemove={handleMouseMove}
    onmouseleave={handleMouseLeave}
    onclick={handleClick}
  >
    <svg width={svg_width} height={svg_height} class="block">
      <defs>
        <SoFarPattern id={pattern_id} background />
        <UncoveredPattern id={uncovered_pattern_id} background />
      </defs>
      {#each cells as cell, i (cell.date.getTime())}
        {@const box = boxes[i]}
        {@const nonhealthy =
          cell.state === "classified" && cell.color !== "green" && cell.color !== "gray"}
        <g
          opacity={hover_index < 0
            ? 1
            : 0.35 +
              0.65 *
                Math.max(
                  0,
                  1 - Math.abs(box.x + box.width / 2 - anchor_x) / Math.max(1, box.width + cellGap)
                )}
        >
          <rect
            role="img"
            data-date={cell.date.toISOString()}
            data-pending={cell.pending || undefined}
            data-state={cell.state}
            data-classification={cell.color}
            x={box.x}
            y={0}
            width={box.width}
            height={STRIP_HEIGHT}
            rx="3"
            class={cell.state === "future" ? "fill-segment-track" : ""}
            style:fill={getCellFill(cell, nonhealthy)}
            opacity={cell.pending ? 1 : cell.opacity}
          />
          {#if cell.pending && nonhealthy}
            <rect
              class="pointer-events-none"
              x={box.x + 0.5}
              y={0.5}
              width={Math.max(0, box.width - 1)}
              height={STRIP_HEIGHT - 1}
              rx="2.5"
              fill="none"
              stroke="var(--color-{cell.color}-700)"
            />
          {/if}
        </g>
      {/each}

      <!-- Aligned to a plot, the plot's own axis names the dates. -->
      {#if cells.length && !is_plot_aligned}
        <text class="fill-gray-600 text-[10px]" x={0} y={STRIP_HEIGHT + 13} text-anchor="start"
          >{formatDate(cells[0].date)}</text
        >
        <text
          class="fill-gray-600 text-[10px]"
          x={svg_width}
          y={STRIP_HEIGHT + 13}
          text-anchor="end">{formatDate(cells[cells.length - 1].date)}</text
        >
      {/if}
    </svg>

    {#if hover_cell && is_own_tooltip_shown}
      <div
        bind:this={tooltip.ref}
        class="pointer-events-none absolute z-50 w-max max-w-full rounded-sm bg-background-100 p-2 text-sm whitespace-nowrap text-gray-1000 shadow-lg"
        style={tooltip.style(anchor_x, 0, STRIP_HEIGHT)}
      >
        <div class="flex flex-wrap gap-x-1 text-xs font-medium">
          <span class="whitespace-nowrap">{formatDate(hover_cell.date)}</span>
          {#if hover_cell.end_date}
            <span class="whitespace-nowrap">to {formatDate(hover_cell.end_date)}</span>
          {/if}
        </div>
        {#if hover_cell.pending}
          <div class="mt-1 text-xs text-gray-700">So far · awaiting observations</div>
        {/if}
        {#if hover_cell.state === "uncovered"}
          <p class="mt-1 text-xs text-gray-700">Not checked · nothing reported on this window</p>
        {:else if hover_cell.state === "future"}
          <p class="mt-1 text-xs text-gray-700">Not yet · this window has not started</p>
        {:else}
          <div class="mt-1 flex items-center gap-1.5">
            <div
              class="h-2.5 w-2.5 rounded-xs"
              style="background: var(--color-{hover_cell.color}-500); opacity: {hover_cell.opacity};"
            ></div>
            {#if resolved_series}
              <span class="text-xs text-gray-700">{resolved_series}</span>
            {/if}
            {#if hover_cell.value === null}
              <code class="text-xs font-semibold">No data</code>
            {:else if !hover_cell.empty}
              <code class="text-xs font-semibold">{formatValue(hover_cell.value)}</code>
            {/if}
          </div>
        {/if}
        {#if hover_cell.member_count > 1 && !hover_cell.empty}
          <div class="mt-1 text-xs text-gray-600">
            {rules.length ? "Worst" : "Average"} of {hover_cell.member_count} intervals
          </div>
        {/if}
      </div>
    {/if}
  </div>
</div>
