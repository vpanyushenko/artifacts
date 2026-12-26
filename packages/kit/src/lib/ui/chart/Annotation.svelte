<script lang="ts">
  import { FILL_COLORS, STROKE_COLORS } from "#lib/utils/colors.js";
  import type { Color } from "#lib/utils/types.d.ts";
  import { onDestroy, onMount } from "svelte";
  import type { Component } from "svelte";
  import { clipAnnotationToDomain } from "./annotations.js";
  import type { ChartAnnotationItem } from "./chart.d.ts";
  import { getChartContext } from "./context.svelte.js";

  /**
   * `badge` overrides what a badge reads, receiving every annotation it stands for since crowded ones
   * merge. A falsy return falls back to the count.
   */
  type Props = {
    annotations?: ChartAnnotationItem<Date | string>[];
    color?: Color;
    badge?: (annotations: ChartAnnotationItem<Date | string>[]) => string | undefined;
    badgeIcon?: Component;
    onannotationselect?: (annotations: ChartAnnotationItem<Date | string>[]) => void;
  };

  let { annotations = [], color = "red", badge, badgeIcon, onannotationselect }: Props = $props();

  const ctx = getChartContext();
  const component_id = $props.id();
  const group_id = `annotation-${component_id}`;

  const group = {
    id: group_id,
    get annotations() {
      return annotations;
    },
    get color() {
      return color;
    },
    get badge() {
      return badge;
    },
    get badgeIcon() {
      return badgeIcon;
    },
    get onannotationselect() {
      return onannotationselect;
    }
  };

  onMount(() => {
    ctx.annotationGroups = [...ctx.annotationGroups, group];
  });

  onDestroy(() => {
    ctx.annotationGroups = ctx.annotationGroups.filter((candidate) => candidate.id !== group_id);
  });

  let stroke_class = $derived(color === "gray" ? "stroke-gray-600" : STROKE_COLORS[color]);

  let fills = $derived.by(() => {
    if (!annotations?.length || !ctx.width) return [];

    const domain = ctx.xScale.domain();
    const domain_start = domain[0].getTime();
    const domain_end = domain[1].getTime();
    const domain_ms = domain_end - domain_start;

    if (domain_ms <= 0) return [];

    return annotations.flatMap((annotation, index) => {
      const clipped = clipAnnotationToDomain(annotation, domain_start, domain_end);

      if (!clipped) return [];

      const x = ((clipped.start - domain_start) / domain_ms) * ctx.width;
      const end_x = ((clipped.end - domain_start) / domain_ms) * ctx.width;

      return [
        {
          key: annotation.id ?? `${clipped.start}-${clipped.end}-${index}`,
          x,
          width: Math.max(0, end_x - x),
          isPoint: clipped.isPoint,
          isOngoing: clipped.isOngoing
        }
      ];
    });
  });
</script>

<g>
  {#each fills as fill (fill.key)}
    {#if fill.isPoint}
      <line class="{stroke_class} stroke-2" x1={fill.x} x2={fill.x} y1="0" y2={ctx.height} />
      <circle class={FILL_COLORS[color]} cx={fill.x} cy="4" r="4" />
    {:else}
      <rect
        class="{FILL_COLORS[color]} opacity-20"
        x={fill.x}
        y="0"
        width={fill.width}
        height={ctx.height}
      />
      <line class="{stroke_class} stroke-2" x1={fill.x} x2={fill.x} y1="0" y2={ctx.height} />
      <line
        class="{stroke_class} stroke-2"
        class:animate-pulse={fill.isOngoing}
        x1={fill.x + fill.width}
        x2={fill.x + fill.width}
        y1="0"
        y2={ctx.height}
      />
    {/if}
  {/each}
</g>
