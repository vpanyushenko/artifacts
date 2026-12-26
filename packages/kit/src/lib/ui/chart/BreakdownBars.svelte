<script lang="ts">
  import { METER_SEGMENT_COLORS } from "#lib/utils/colors.js";
  import type { Color } from "#lib/utils/types.d.ts";
  import { formatBreakdownValue, formatShare } from "./breakdown.js";
  import type { BreakdownBarScale, BreakdownRow } from "./breakdown.js";
  import type { ChartMotion } from "./chart.d.ts";
  import ChartTooltip from "./Tooltip.svelte";
  import TooltipFrame from "./TooltipFrame.svelte";

  /**
   * Horizontal ranked bars over a NOMINAL group, two lines each: the label with the value and its
   * share of the frame in muted ink, then the bar across the whole width on a light track, so a long
   * label never squeezes the bar and a row fits a narrow panel. Rows draw in the order given; a
   * folded `Other` row is pinned below the list so it stays visible while the list scrolls. Hovering
   * a row opens the cartesian chart's tooltip panel and reports the row upward, where the breakdown's
   * caption answers it.
   */
  type Props = {
    data: BreakdownRow[];
    /**
     * The value a full-length bar stands for under `largest`: the largest REAL group, so a long
     * `Other` tail does not flatten every bar. A bar past it fills the track and fades out over its
     * last 24px; its value and share still read the real number.
     */
    scaleMax: number;
    barScale?: BreakdownBarScale;
    units?: string;
    /** The hue of a row that carries no `color` of its own. */
    color?: Color;
    /** Scroll the ranked rows past this many. The Other row stays pinned below them. */
    visibleRows?: number;
    showTooltip?: boolean;
    motion?: ChartMotion;
    /** Reports the hovered row's `key`, and null when the pointer leaves. */
    onrowhover?: (key: string | null) => void;
  };

  let {
    data,
    scaleMax,
    barScale = "largest",
    units = "",
    color = "blue",
    visibleRows,
    showTooltip = true,
    motion = "smooth",
    onrowhover
  }: Props = $props();

  const ROW_HEIGHT_PX = 36;
  // The gap the cartesian tooltip keeps from its crosshair, here from the pointer.
  const TOOLTIP_GAP_PX = 24;
  // A mask rather than a painted gradient, so the faded end shows whatever surface the bar sits on
  // in either theme.
  const CLIPPED_BAR_MASK = "linear-gradient(to right, black calc(100% - 24px), transparent)";

  let total = $derived(data.reduce((sum, row) => sum + row.value, 0));
  // Under `total` the track is the whole frame, so no bar passes it.
  let full_track = $derived(barScale === "total" ? total : scaleMax);

  let lines = $derived(
    data.map((row, index) => {
      const drawn = row.drawn ?? row.value;
      let row_color = row.color ?? color;

      if (row.isOther) row_color = "gray";

      return {
        key: `${index}-${row.key}`,
        row,
        value_text: formatBreakdownValue(row.value, units),
        share_text: formatShare(row.value, total),
        color: row_color,
        fraction: full_track > 0 ? Math.min(1, Math.max(0, drawn / full_track)) : 0,
        is_clipped: full_track > 0 && drawn > full_track
      };
    })
  );

  let ranked_lines = $derived(lines.filter((line) => !line.row.isOther));
  let other_lines = $derived(lines.filter((line) => line.row.isOther));
  let is_scrolling = $derived(visibleRows !== undefined && ranked_lines.length > visibleRows);
  // Overlay scrollbars hide until touched, so the list's bottom edge fades while rows remain below.
  let is_scrolled_to_end = $state(false);

  let root = $state<HTMLDivElement>();
  let root_width = $state(0);
  let hovered = $state<{ key: string; x: number; y: number } | null>(null);
  // Looked up by key rather than held, so a frame change under a still pointer updates the tooltip.
  let hovered_line = $derived(
    hovered ? lines.find((line) => line.key === hovered?.key) : undefined
  );

  function trackScrollEnd(event: Event) {
    const list = event.currentTarget as HTMLElement;

    is_scrolled_to_end = list.scrollTop + list.clientHeight >= list.scrollHeight - 1;
  }

  /** The tooltip rides beside the pointer, level with the hovered row's middle. */
  function trackPointer(event: PointerEvent, line: (typeof lines)[number]) {
    if (!root) return;

    const root_rect = root.getBoundingClientRect();
    const row_rect = (event.currentTarget as HTMLElement).getBoundingClientRect();

    if (hovered?.key !== line.key) onrowhover?.(line.row.key);

    hovered = {
      key: line.key,
      x: event.clientX - root_rect.left,
      y: row_rect.top - root_rect.top + row_rect.height / 2
    };
  }

  function clearHover() {
    if (hovered) onrowhover?.(null);

    hovered = null;
  }

  function barWidth(fraction: number) {
    if (fraction <= 0) return "0px";

    return `max(2px, ${fraction * 100}%)`;
  }

  // The same side rule the cartesian tooltip starts from: open toward the roomier half.
  let tooltip_transform = $derived.by(() => {
    if (hovered && hovered.x > root_width / 2) {
      return `translate(calc(-100% - ${TOOLTIP_GAP_PX}px), -50%)`;
    }

    return `translate(${TOOLTIP_GAP_PX}px, -50%)`;
  });
</script>

{#snippet barRow(line: (typeof lines)[number])}
  <div
    role="presentation"
    class="flex flex-col justify-center gap-1 rounded-sm px-1 hover:bg-hover"
    style:height="{ROW_HEIGHT_PX}px"
    onpointermove={(event) => trackPointer(event, line)}
    onpointerleave={clearHover}
  >
    <div class="flex min-w-0 items-baseline justify-between gap-3">
      <span class="truncate {line.row.isOther ? 'text-gray-700' : 'text-gray-900'}">
        {line.row.label}
      </span>
      <span class="shrink-0 whitespace-nowrap tabular-nums">
        <span class="text-gray-1000">{line.value_text}</span>
        <span class="ml-1 text-gray-700">{line.share_text}</span>
      </span>
    </div>
    <div class="h-2 overflow-hidden rounded-full bg-gray-alpha-100">
      <!-- ChartColumn's shade, so the bars and the columns of one breakdown read alike. -->
      <div
        data-breakdown-bar={line.is_clipped ? "clipped" : "scaled"}
        class="h-2 rounded-full {METER_SEGMENT_COLORS[line.color]}"
        style:width={barWidth(line.fraction)}
        style:mask-image={line.is_clipped ? CLIPPED_BAR_MASK : undefined}
      ></div>
    </div>
  </div>
{/snippet}

<div
  data-chart="breakdown-bars"
  class="relative flex min-w-0 flex-col text-xs"
  bind:this={root}
  bind:clientWidth={root_width}
>
  <div
    class={is_scrolling ? "[scrollbar-gutter:stable] overflow-y-auto overscroll-contain" : ""}
    style:max-height={is_scrolling && visibleRows ? `${visibleRows * ROW_HEIGHT_PX}px` : undefined}
    style:mask-image={is_scrolling && !is_scrolled_to_end
      ? `linear-gradient(to bottom, black calc(100% - ${ROW_HEIGHT_PX}px), transparent)`
      : undefined}
    onscroll={(event) => {
      trackScrollEnd(event);
      clearHover();
    }}
  >
    {#each ranked_lines as line (line.key)}
      {@render barRow(line)}
    {/each}
  </div>
  {#if other_lines.length}
    <div
      class="mt-1 border-t border-gray-alpha-200 pt-1 {is_scrolling
        ? '[scrollbar-gutter:stable] overflow-y-hidden'
        : ''}"
    >
      {#each other_lines as line (line.key)}
        {@render barRow(line)}
      {/each}
    </div>
  {/if}

  {#if showTooltip && hovered && hovered_line}
    <div
      class="pointer-events-none absolute z-50 rounded-sm bg-background-100 text-sm whitespace-nowrap text-gray-1000 shadow-lg"
      style:left="{hovered.x}px"
      style:top="{hovered.y}px"
      style:transform={tooltip_transform}
    >
      <TooltipFrame {motion} onresize={() => {}}>
        <ChartTooltip
          {motion}
          timestamp={hovered_line.row.label}
          data={[{ label: "", value: hovered_line.value_text, color: hovered_line.color }]}
        />
      </TooltipFrame>
    </div>
  {/if}
</div>
