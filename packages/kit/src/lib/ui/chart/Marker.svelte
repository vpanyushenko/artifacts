<script lang="ts">
  import type { SeriesColor } from "#lib/utils/types.d.ts";
  import type { ComponentProps } from "svelte";
  import type BaseMarker from "../marker/Marker.svelte";
  import { getChartContext } from "./context.svelte.js";

  type MarkerProps = ComponentProps<typeof BaseMarker>;

  /**
   * One reading marked on its own with Kit's Marker, and an optional label kept inside the plot.
   *
   * It widens the y axis to its reading but carries no series, so it never joins the tooltip, the
   * legend or the bucket cadence of the marks it sits on.
   */
  type Props = {
    x: Date;
    y: number;
    shape?: NonNullable<MarkerProps["shape"]>;
    /** A ring shows the card inside it, so a line running through the reading stays hidden. */
    variant?: NonNullable<MarkerProps["variant"]>;
    size?: NonNullable<MarkerProps["size"]>;
    color?: SeriesColor;
    animation?: MarkerProps["animation"];
    label?: string;
    /** Plots against the right-hand y axis, which the chart adds for a second unit. */
    axis?: "left" | "right";
  };

  let {
    x,
    y,
    shape = "circle",
    variant = "fill",
    size = "md",
    color = "ink",
    animation,
    label,
    axis = "left"
  }: Props = $props();

  const ctx = getChartContext();
  const id = $props.id();

  const entry = {
    get axis() {
      return axis;
    },
    id,
    type: "marker",
    get series() {
      return [];
    },
    get extent(): [number, number] | null {
      return Number.isFinite(y) ? [y, y] : null;
    },
    get downsampled() {
      return false;
    }
  };

  const marker = {
    id,
    get x() {
      return x;
    },
    get y() {
      return y;
    },
    get axis() {
      return axis;
    },
    get shape() {
      return shape;
    },
    get variant() {
      return variant;
    },
    get size() {
      return size;
    },
    get color() {
      return color;
    },
    get animation() {
      return animation;
    },
    get label() {
      return label;
    }
  };

  $effect(() => ctx.registerMark(entry));
  $effect(() => ctx.registerMarker(marker));
</script>
