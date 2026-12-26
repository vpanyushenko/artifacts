<script lang="ts">
  import { TriangleAlert } from "@lucide/svelte";
  import KeyboardShortcut from "#lib/ui/shortcuts/KeyboardShortcut.svelte";
  import { BG_COLORS, BORDER_COLORS } from "#lib/utils/colors.js";
  import type { SeriesColor } from "#lib/utils/types.d.ts";
  import { fade } from "svelte/transition";
  import type { ChartMotion } from "./chart.d.ts";
  import { motionEnabled } from "./motion.svelte.js";

  type Props = {
    timestamp: string;
    motion?: ChartMotion;
    data?: {
      label: string;
      value: string | null;
      inProgress?: boolean;
      lo?: string | null;
      est?: string | null;
      hi?: string | null;
      has_range?: boolean;
      trend?: string;
      trend_sign?: boolean | null;
      trend_summary?: string | null;
      projected?: boolean;
      warn?: boolean;
      color: SeriesColor;
    }[];
    showTrends?: boolean;
    showHint?: boolean;
  };

  let {
    timestamp,
    motion = "smooth",
    data = [],
    showTrends = false,
    showHint = false
  }: Props = $props();

  let enabled = $derived(motionEnabled(() => motion));
  let fade_options = $derived({ duration: enabled ? 100 : 0 });

  let show_projections = $derived(data.some((row) => row.est));
  // A trend is a statement about measured history; a bucket that is ALL estimate has nothing for
  // it to say, so the whole column stays home rather than presiding over empty cells.
  let all_est = $derived(data.length > 0 && data.every((row) => row.est));
  let any_warn = $derived(data.some((row) => row.warn));
  // The overall summary earns a line only where it reads as ONE claim: a single series. Multi-series
  // tooltips already carry a signed reading per row, and a rate list on top of ten rows drowned the
  // panel. A warned estimate keeps the footer for its warning.
  let growth_summary = $derived(
    showTrends && !all_est && data.length === 1 && !any_warn
      ? (data[0]?.trend_summary ?? null)
      : null
  );
  // One bucket per tooltip: rows carry a low bound only when the whole bucket is estimate-only,
  // where the left column stops being a measurement and the header must say so.
  let bounds_label = $derived(data.some((row) => row.lo) ? "min" : "now");
  // A column earns its place only when some row fills it. A projection given no lo or hi has an
  // estimate and nothing else, so it shows that one number, with no empty NOW or MAX beside it.
  let has_bounds_column = $derived(
    !show_projections || data.some((row) => row.value !== null || row.lo)
  );
  let has_max_column = $derived(data.some((row) => row.hi));
  // The track draws a range, so it appears only where a row has one to place its estimate in.
  let has_track = $derived(data.some((row) => row.est && row.has_range));
</script>

<div class="mb-1 text-xs font-semibold opacity-60">{timestamp}</div>

<table class="w-full font-mono text-xs">
  <!-- The header only earns its row when a column needs labeling: the Trend legend, or the
       estimate columns. It also carries the state: the left column is NOW while the bucket still
       measures, MIN once every reading is an estimate. -->
  {#if showTrends || show_projections}
    <thead transition:fade={fade_options}>
      <tr class="text-left text-[10px] leading-none text-gray-600 uppercase">
        <th class="pr-4 font-normal">
          {#if showTrends}Series{/if}
        </th>
        {#if has_bounds_column}
          <th class="text-right font-normal">
            {#if show_projections}{bounds_label}{:else if showTrends}Value{/if}
          </th>
        {/if}
        {#if show_projections}
          <th
            class="pl-3 font-normal {has_track ? 'text-center' : 'text-right'}"
            transition:fade={fade_options}
          >
            est.
          </th>
          {#if has_max_column}
            <th class="pl-3 text-right font-normal" transition:fade={fade_options}>max</th>
          {/if}
        {/if}
        {#if showTrends && !all_est}
          <th class="pl-4 text-right font-normal">
            <span class="flex items-center justify-end gap-1">
              <span class="inline-block w-4 border-t-2 border-dashed"></span>
              <span>vs trend</span>
            </span>
          </th>
        {/if}
      </tr>
    </thead>
  {/if}

  <tbody>
    {#each data as { label, value, inProgress, lo, est, hi, trend, trend_sign, projected, warn, color }, index (index)}
      <tr>
        <td class="pr-4">
          <span class="flex items-center gap-2">
            <!--
              A swatch rather than coloured label text: it samples the colour the chart actually
              drew, and it leaves the label at full foreground contrast instead of whatever
              contrast a mid-scale text colour happens to give on this theme. It also has a second
              state to spend, which coloured text does not.

              Hollow means the reading was FITTED, not measured. Per row rather than per tooltip,
              because a bucket straddling the forecast boundary genuinely mixes the two.
            -->
            {#if projected}
              <span
                class="inline-block h-2 w-2 shrink-0 rounded-full border-2 bg-transparent {BORDER_COLORS[
                  color
                ]}"
              ></span>
            {:else}
              <span class="inline-block h-2 w-2 shrink-0 rounded-full {BG_COLORS[color]}"></span>
            {/if}
            <span>{label}</span>
            {#if warn}
              <!-- The fit behind this row's estimate is low confidence: the model explains little
                   of the history, or its first projected bucket leaves the recent range. -->
              <TriangleAlert class="h-3 w-3 shrink-0 text-amber-800" aria-label="low confidence" />
            {/if}
          </span>
        </td>
        {#if has_bounds_column}
          <td class="text-right">
            {#if value !== null}
              {value}
              {#if inProgress}<span class="opacity-60">(so far)</span>{/if}
            {:else if lo}
              <span class="text-[10px] leading-none text-gray-700">{lo}</span>
            {/if}
          </td>
        {/if}
        {#if show_projections}
          <!-- The estimate sits as a labeled chip in the middle of its track on every row, so the
               column reads straight down; MIN and MAX beside it give the range. A chip placed by
               where it falls in that range would sit ragged, at a spot each row's own range gives
               a different meaning. The track hatches in the series colour, the same stripes the
               chart's ghost bars wear. -->
          <td class="py-0.5 pl-3 {has_track ? '' : 'text-right'}" transition:fade={fade_options}>
            {#if est && !has_track}
              <span class:text-gray-900={value !== null}>{est}</span>
            {:else if est}
              <span class="relative block h-4 w-32" data-tooltip-estimate-track>
                <span
                  class="absolute inset-0 overflow-hidden rounded-full opacity-40"
                  style="background: repeating-linear-gradient(45deg, var(--color-{color}-500) 0 2px, transparent 2px 6px)"
                ></span>
                <span
                  class="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-gray-alpha-400 bg-background-100 px-1 text-[10px] leading-3"
                  data-tooltip-estimate
                >
                  <!-- Secondary while a measured value holds the row's headline; primary when
                       the estimate IS the headline. -->
                  <span class:text-gray-900={value !== null}>{est}</span>
                </span>
              </span>
            {/if}
          </td>
          {#if has_max_column}
            <td class="pl-3 text-right" transition:fade={fade_options}>
              {#if hi}
                <span class="text-[10px] leading-none text-gray-700">{hi}</span>
              {/if}
            </td>
          {/if}
        {/if}
        {#if showTrends && !all_est}
          <td class="pl-4 text-right">
            {#if trend_sign === true}
              <span class="text-green-800">{trend}</span>
            {:else if trend_sign === false}
              <span class="text-red-800">{trend}</span>
            {:else}
              <span class="text-gray-700">{trend}</span>
            {/if}
          </td>
        {/if}
      </tr>
    {/each}
  </tbody>
</table>

{#if any_warn}
  <!-- The triangle locates WHICH series; this sentence is what it means. `w-0 min-w-full` makes
       the sentence adopt the table's width instead of negotiating its own: a wrappable block in a
       shrink-wrapped panel otherwise widens the tooltip by however much room the viewport happens
       to leave, and the same tooltip renders at a different width every hover. -->
  <div
    class="mt-1.5 flex w-0 min-w-full items-start gap-1.5 border-t border-gray-alpha-200 pt-1.5 text-[10px] leading-3 whitespace-normal text-gray-800"
  >
    <TriangleAlert class="mt-px h-3 w-3 shrink-0 text-amber-800" />
    <span>Low confidence: this data has no clear trend, so the estimates are rough guesses.</span>
  </div>
{/if}

{#if growth_summary}
  <div
    class="mt-1.5 w-0 min-w-full border-t border-gray-alpha-200 pt-1.5 text-[10px] leading-3 whitespace-normal text-gray-800"
  >
    Trend: {growth_summary}.
  </div>
{/if}

{#if showHint}
  {const hint_first = $derived(!any_warn && !growth_summary)}
  <!--
    The key renders through the shared shortcut chip so it looks like every other shortcut in the
    product, and so it inherits that component's own touch handling rather than inventing a second
    rule for when a keyboard hint is meaningless.
  -->
  <!--
    The dimming sits on the WORDS, never on the row. The shortcut chip already ships its own muted
    greys, so an opacity on the container multiplies with them and takes the key from readable to
    barely there: the border lands about 32 off the panel behind it.
  -->
  <div
    class="mt-1.5 flex items-center gap-1 border-gray-alpha-200 text-xs"
    class:border-t={hint_first}
    class:pt-1.5={hint_first}
  >
    <span class="opacity-60">Hold</span>
    <KeyboardShortcut keys="h" size="small" />
    <span class="opacity-60">to see behind</span>
  </div>
{/if}
