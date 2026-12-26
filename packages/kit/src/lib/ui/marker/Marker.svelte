<script lang="ts">
  import type { SeriesColor } from "#lib/utils/types.d.ts";
  import type { HTMLAttributes } from "svelte/elements";
  import { merge } from "../../utils/css.js";

  type MarkerShape = "circle" | "square" | "pill";

  type MarkerVariant =
    "fill" | "fill-hatched" | "fill-subtle" | "ring" | "ring-hatched" | "ring-dashed";

  type MarkerSize = "xs" | "sm" | "md" | "lg" | "xl";

  type Props = {
    shape?: MarkerShape;
    color?: SeriesColor;
    variant?: MarkerVariant;
    size?: MarkerSize;
    animation?: "ping" | "pulse";
    label?: string;
    class?: string;
  } & Omit<
    HTMLAttributes<HTMLSpanElement>,
    "aria-hidden" | "aria-label" | "class" | "color" | "role"
  >;

  let {
    shape = "circle",
    color = "gray",
    variant = "fill",
    size = "sm",
    animation = undefined,
    label = undefined,
    class: classes = "",
    ...props
  }: Props = $props();

  /** A pill keeps its height and grows sideways, so it reads as a bar in a row of them. */
  const SIZES: Record<MarkerShape, Record<MarkerSize, string>> = {
    circle: {
      xs: "h-1.5 min-h-1.5 w-1.5 min-w-1.5",
      sm: "h-2 min-h-2 w-2 min-w-2",
      md: "h-3 min-h-3 w-3 min-w-3",
      lg: "h-4 min-h-4 w-4 min-w-4",
      xl: "h-6 min-h-6 w-6 min-w-6"
    },
    square: {
      xs: "h-1.5 min-h-1.5 w-1.5 min-w-1.5",
      sm: "h-2 min-h-2 w-2 min-w-2",
      md: "h-3 min-h-3 w-3 min-w-3",
      lg: "h-4 min-h-4 w-4 min-w-4",
      xl: "h-6 min-h-6 w-6 min-w-6"
    },
    pill: {
      xs: "h-1.5 min-h-1.5 w-6 min-w-6",
      sm: "h-2 min-h-2 w-8 min-w-8",
      md: "h-3 min-h-3 w-10 min-w-10",
      lg: "h-4 min-h-4 w-12 min-w-12",
      xl: "h-6 min-h-6 w-16 min-w-16"
    }
  };

  const RADII: Record<MarkerShape, string> = {
    circle: "rounded-full",
    square: "rounded-xs",
    pill: "rounded-full"
  };

  const FILLS: Record<SeriesColor, string> = {
    gray: "bg-gray-600",
    red: "bg-red-600",
    green: "bg-green-600",
    blue: "bg-blue-600",
    amber: "bg-amber-600",
    teal: "bg-teal-600",
    purple: "bg-purple-600",
    pink: "bg-pink-600",
    lime: "bg-lime-600",
    indigo: "bg-indigo-600",
    fuchsia: "bg-fuchsia-600",
    orange: "bg-orange-600",
    ink: "bg-gray-1000",
    primary: "bg-primary"
  };

  const SUBTLE_FILLS: Record<SeriesColor, string> = {
    gray: "bg-gray-300",
    red: "bg-red-300",
    green: "bg-green-300",
    blue: "bg-blue-300",
    amber: "bg-amber-300",
    teal: "bg-teal-300",
    purple: "bg-purple-300",
    pink: "bg-pink-300",
    lime: "bg-lime-300",
    indigo: "bg-indigo-300",
    fuchsia: "bg-fuchsia-300",
    orange: "bg-orange-300",
    ink: "bg-gray-500",
    primary: "bg-primary/30"
  };

  const BORDERS: Record<SeriesColor, string> = {
    gray: "border-gray-600",
    red: "border-red-600",
    green: "border-green-600",
    blue: "border-blue-600",
    amber: "border-amber-600",
    teal: "border-teal-600",
    purple: "border-purple-600",
    pink: "border-pink-600",
    lime: "border-lime-600",
    indigo: "border-indigo-600",
    fuchsia: "border-fuchsia-600",
    orange: "border-orange-600",
    ink: "border-gray-1000",
    primary: "border-primary"
  };

  /**
   * Ring weight grows with the marker. A 2px ring inside a 6 or 8px marker leaves almost no hole
   * and reads as a muddy filled dot, so the two smallest sizes keep a hairline. Dashed stays 1px
   * everywhere: at 2px the dashes close their gaps on a 12px square and it reads as a plain ring.
   */
  const RING_WIDTHS: Record<MarkerSize, string> = {
    xs: "border",
    sm: "border",
    md: "border-2",
    lg: "border-2",
    xl: "border-2"
  };

  /**
   * The uptime strip's hatch for windows nobody checked (UncoveredPattern): 1.6px stripes every 5px
   * at the same angle, so a hatched marker and an unchecked bucket read as the same thing. A
   * hatched ring draws its stripes lighter so the ring still outlines the shape.
   */
  function createHatch(stripe_color: SeriesColor, opacity: number) {
    let variable = `--${stripe_color}-600-hsla`;

    if (stripe_color === "ink") variable = "--gray-1000-hsla";
    else if (stripe_color === "primary") variable = "--primary-hsla";

    return `background-image: repeating-linear-gradient(45deg, hsla(var(${variable}) / ${opacity}) 0 1.6px, transparent 1.6px 5px);`;
  }

  let look_classes = $derived.by(() => {
    if (variant === "fill") return FILLS[color];
    if (variant === "fill-subtle") return SUBTLE_FILLS[color];
    if (variant === "fill-hatched") return "";
    if (variant === "ring-dashed") return `border border-dashed ${BORDERS[color]}`;

    return `${RING_WIDTHS[size]} ${BORDERS[color]}`;
  });

  let hatch_style = $derived.by(() => {
    if (variant === "fill-hatched") return createHatch(color, 1);
    if (variant === "ring-hatched") return createHatch(color, 0.6);

    return undefined;
  });

  const PING_COLORS: Record<SeriesColor, string> = {
    gray: "bg-gray-700",
    red: "bg-red-700",
    green: "bg-green-700",
    blue: "bg-blue-700",
    amber: "bg-amber-700",
    teal: "bg-teal-700",
    purple: "bg-purple-700",
    pink: "bg-pink-700",
    lime: "bg-lime-700",
    indigo: "bg-indigo-700",
    fuchsia: "bg-fuchsia-700",
    orange: "bg-orange-700",
    ink: "bg-gray-1000",
    primary: "bg-primary"
  };
</script>

<span
  class={merge("group relative flex shrink-0", SIZES[shape][size], classes)}
  role={label ? "img" : undefined}
  aria-label={label}
  aria-hidden={label ? undefined : "true"}
  {...props}
>
  {#if animation === "ping"}
    <span
      class="absolute inline-flex h-full w-full animate-ping {RADII[shape]} {PING_COLORS[color]}"
    ></span>
  {/if}
  <span
    class="relative inline-flex h-full w-full {RADII[shape]} {look_classes}"
    class:animate-pulse={animation === "pulse"}
    style={hatch_style}
  ></span>
</span>
