<script lang="ts">
  import { getColor } from "#lib/utils/colors.js";
  import type { Color } from "#lib/utils/types.d.ts";
  import { hierarchy, partition } from "d3-hierarchy";
  import { arc } from "d3-shape";
  import AnnotationBadge from "./AnnotationBadge.svelte";
  import type { ChartAnnotationItem, ChartMotion } from "./chart.d.ts";
  import { getChartGroup, resolveChartSyncKey } from "./group.svelte.js";
  import { addUnits } from "./index";
  import { createChartSpring } from "./motion.svelte.js";
  import { createTimeSeriesState } from "./timeseries.svelte.js";
  import TimeSeriesControls from "./TimeSeriesControls.svelte";

  type SunburstNode = {
    name: string;
    value?: number;
    children?: SunburstNode[];
  };

  type Props = {
    motion?: ChartMotion;
    data?: SunburstNode;
    timeSeriesData?: { x: Date; y: number; z: string }[];
    showBrush?: boolean;
    colors?: { label: string; color: Color | string }[];
    showTooltip?: boolean;
    units?: string | null;
    width?: number;
    height?: number;
    innerRadius?: number;
    onclick?: (node: any) => void;
    currentIso?: string;
    syncKey?: string | false;
    annotations?: ChartAnnotationItem<Date | string>[];
    onannotationselect?: (annotations: ChartAnnotationItem<Date | string>[]) => void;
  };

  let {
    motion = "smooth",
    data = { name: "root", children: [] },
    timeSeriesData = [],
    showBrush = true,
    colors = [],
    showTooltip = true,
    units = "",
    width = 400,
    height = 400,
    innerRadius = 40,
    onclick,
    currentIso = $bindable(""),
    syncKey,
    annotations = [],
    onannotationselect
  }: Props = $props();

  const component_id = $props.id();
  const gradient_id = `sunburst-gradient-${component_id}`;

  const card_group = getChartGroup();
  let sync_key = $derived(resolveChartSyncKey(syncKey, card_group));

  const ts = createTimeSeriesState({
    data: () => timeSeriesData,
    annotations: () => annotations,
    syncKey: () => sync_key
  });
  let playing = $state(false);

  $effect(() => {
    currentIso = ts.timestamp;
  });

  let has_timeseries = $derived(timeSeriesData.length > 0);

  let effective_data: SunburstNode = $derived.by(() => {
    if (!has_timeseries) return data;

    const slice = ts.display;

    if (!slice.length) return data;

    return {
      name: "root",
      children: slice.map((d) => ({ name: d.z, value: d.y }))
    };
  });

  let hovered: {
    name: string;
    value: number;
    depth: number;
    color: string;
    index: number;
  } | null = $state(null);

  let radius = $derived(Math.min(width, height) / 2);

  let root = $derived.by(() => {
    const r = hierarchy(effective_data)
      .sum((d) => d.value ?? 0)
      .sort((a, b) => (b.data.value ?? 0) - (a.data.value ?? 0));

    partition<SunburstNode>().size([2 * Math.PI, radius])(r);
    return r;
  });

  let max_depth = $derived.by(() => {
    let max = 0;

    root.each((d) => {
      if (d.depth > max) max = d.depth;
    });

    return max;
  });

  let ring_width = $derived((radius - innerRadius) / (max_depth || 1));

  let nodes = $derived.by(() => {
    const result: any[] = [];

    root.each((d) => {
      if (d.depth > 0) {
        result.push(d);
      }
    });

    return result;
  });

  function nodeKey(node: any): string {
    return JSON.stringify(
      node
        .ancestors()
        .map((ancestor: any) => ancestor.data.name)
        .reverse()
    );
  }
  const shapes = createChartSpring(
    () => nodes.map((node) => ({ x0: node.x0, x1: node.x1 })),
    () => motion,
    { reset: () => JSON.stringify(nodes.map(nodeKey)) }
  );
  let drawn_nodes = $derived(
    nodes.map((node, index) => ({ ...node, ...(shapes.current[index] ?? {}) }))
  );

  let arcGen = $derived(
    arc()
      .startAngle((d: any) => d.x0)
      .endAngle((d: any) => d.x1)
      .padAngle((d: any) => Math.min((d.x1 - d.x0) / 2, 0.005))
      .padRadius(radius / 2)
      .innerRadius((d: any) => innerRadius + (d.depth - 1) * ring_width)
      .outerRadius((d: any) => innerRadius + d.depth * ring_width - 1)
  );

  /** Gets the color for a node based on its top-level ancestor */
  function getNodeColor(node: any, index: number): string {
    let ancestor = node;

    while (ancestor.depth > 1) ancestor = ancestor.parent;

    const name = ancestor.data.name;
    const match = colors.find((c) => c.label === name);

    if (match) return match.color as string;

    const ancestor_index = nodes.filter((n) => n.depth === 1).indexOf(ancestor);

    return getColor(undefined, ancestor_index >= 0 ? ancestor_index : index);
  }

  function getOpacityForDepth(depth: number): number {
    if (max_depth <= 1) return 0.7;

    return 0.8 - (depth - 1) * (0.4 / max_depth);
  }
</script>

<div class="js-tglow-chart flex w-full flex-col items-center select-none">
  <!-- Tooltip -->
  <div class="flex h-10 w-full items-center">
    {#if hovered && showTooltip}
      <!-- In a narrow container a long name is cut short, rather than run past it. -->
      <div
        class="pointer-events-none max-w-full min-w-0 rounded-sm bg-background-100 p-2 text-sm whitespace-nowrap text-gray-1000"
      >
        <div class="space-x-1 flex flex-row items-center">
          <div
            class="h-4 w-4 shrink-0 rounded-full"
            style="background-color:var(--color-{hovered.color}-600)"
          ></div>
          <code class="font-mono text-sm font-semibold">
            {addUnits(hovered.value, units, { exact: true })?.formatted}
          </code>
          <p class="min-w-0 truncate text-sm">{hovered.name}</p>
          {#if hovered.depth > 1}
            <span class="text-xs text-gray-600">(L{hovered.depth})</span>
          {/if}
        </div>
      </div>
    {:else}
      {const total = $derived(root.value ?? 0)}
      <!-- In a narrow container the date is cut short, keeping the total and the annotations. -->
      <div
        class="w-full min-w-0 rounded-sm bg-background-100 p-2 text-sm whitespace-nowrap text-gray-1000"
      >
        <div class="space-x-1 flex w-full flex-row items-baseline">
          <code class="font-mono text-sm font-semibold">
            {addUnits(total, units, { exact: true })?.formatted}
          </code>
          <p class="text-sm">Total</p>
          <span class="text-gray-600">|</span>
          {#if has_timeseries && ts.timestamp}
            <p class="min-w-0 truncate text-sm text-gray-700">{ts.label}</p>
            {#if ts.currentAnnotations.length > 0}
              <span class="flex-1"></span>
              <AnnotationBadge
                annotations={ts.currentAnnotations}
                onselect={onannotationselect}
                isOngoing={ts.currentAnnotations.some((annotation) => annotation.end == null)}
                class="flex items-center rounded-md bg-error px-2 py-0.5 text-xs text-white ring-1 ring-white"
              >
                {ts.currentAnnotations.length} annotation{ts.currentAnnotations.length > 1
                  ? "s"
                  : ""}
              </AnnotationBadge>
            {/if}
          {:else}
            <p class="text-sm text-gray-700">
              {max_depth}
              {max_depth === 1 ? "level" : "levels"}
            </p>
          {/if}
        </div>
      </div>
    {/if}
  </div>

  <!-- SVG: its own size where it has room, scaled down whole in a narrower container (a phone),
       rather than run past it. -->
  <svg
    {width}
    {height}
    viewBox="{-width / 2} {-height / 2} {width} {height}"
    class="h-auto max-w-full"
  >
    <defs>
      {#each nodes as node, index (index)}
        {const color = $derived(getNodeColor(node, index))}
        <radialGradient
          id="{gradient_id}-{index}"
          gradientUnits="userSpaceOnUse"
          cx="0"
          cy="0"
          r={radius}
        >
          <stop offset="0%" style="stop-color:var(--color-{color}-600);stop-opacity:.7" />
          <stop offset="50%" style="stop-color:var(--color-{color}-600);stop-opacity:.5" />
          <stop offset="75%" style="stop-color:var(--color-{color}-600);stop-opacity:.35" />
          <stop offset="100%" style="stop-color:var(--color-{color}-600);stop-opacity:.1" />
        </radialGradient>
      {/each}
    </defs>

    <g
      role="group"
      onmouseleave={() => {
        hovered = null;
      }}
    >
      {#each nodes as node, index (index)}
        {const color = $derived(getNodeColor(node, index))}

        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <!-- svelte-ignore a11y_mouse_events_have_key_events -->
        <g
          role="group"
          class="outline-hidden"
          tabindex="0"
          onmouseover={() => {
            hovered = {
              name: node.data.name,
              value: node.value ?? 0,
              depth: node.depth,
              color,
              index
            };
          }}
          onfocus={() => {
            hovered = {
              name: node.data.name,
              value: node.value ?? 0,
              depth: node.depth,
              color,
              index
            };
          }}
          onclick={() => {
            if (onclick) onclick(node);
          }}
          onmouseleave={() => {
            hovered = null;
          }}
          onblur={() => {
            hovered = null;
          }}
        >
          <path
            d={arcGen(drawn_nodes[index])}
            fill="url(#{gradient_id}-{index})"
            class="stroke-background-100 stroke-1"
            style="cursor: {onclick ? 'pointer' : 'default'}"
            opacity={getOpacityForDepth(node.depth)}
          />

          <!-- Label for arcs wide enough -->
          {#if node.x1 - node.x0 > 0.3 && node.depth <= 2}
            {const angle = $derived((drawn_nodes[index].x0 + drawn_nodes[index].x1) / 2)}
            {const label_r = $derived(innerRadius + (node.depth - 0.5) * ring_width)}
            {const lx = $derived(Math.sin(angle) * label_r)}
            {const ly = $derived(-Math.cos(angle) * label_r)}
            {const rotation = $derived(angle * (180 / Math.PI) - 90)}
            {const flip = $derived(angle > Math.PI)}
            <text
              x={lx}
              y={ly}
              text-anchor="middle"
              dominant-baseline="central"
              class="pointer-events-none fill-gray-900 text-[10px] font-medium"
              transform="rotate({flip ? rotation + 180 : rotation}, {lx}, {ly})"
            >
              {node.data.name.length > 12 ? node.data.name.substring(0, 10) + ".." : node.data.name}
            </text>
          {/if}
        </g>
      {/each}
    </g>

    <!-- Center label -->
    {#if !has_timeseries}
      <text
        text-anchor="middle"
        dominant-baseline="central"
        class="fill-gray-900 text-xs font-medium"
      >
        {root.data.name}
      </text>
    {/if}
  </svg>

  {#if has_timeseries && showBrush}
    <div class="w-full self-stretch">
      <TimeSeriesControls
        {motion}
        bind:timestampIndex={ts.timestampIndex}
        bind:isPlaying={playing}
        uniqueTimestamps={ts.uniqueTimestamps}
        syncKey={sync_key}
        {annotations}
      />
    </div>
  {/if}
</div>
