<script lang="ts">
  import type { ChipColor } from "#lib/utils/types.d.ts";
  import type { Component, Snippet } from "svelte";
  import { untrack } from "svelte";
  import { prefersReducedMotion } from "svelte/motion";
  import { CHIP_COLORS, CHIP_OUTLINE_COLORS, IconClose } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { readMotionTiming } from "../../utils/motion.js";
  import { getContext as getTooltipContext } from "../tooltip/context.svelte.js";
  import TitleTooltip from "../tooltip/TitleTooltip.svelte";

  type ChipMouseEvent = MouseEvent & { currentTarget: EventTarget & HTMLButtonElement };

  type DeleteHandler = (event: ChipMouseEvent) => void;

  type Props = {
    label?: string | number;
    color?: ChipColor;
    /** `soft` tints the chip with its color; `outline` is the surface's white with a thin ring. */
    theme?: "soft" | "outline";
    /** Shown before the label, such as an eye on a watch. */
    icon?: Component<{ class?: string }>;
    /** Pops the chip when it changes, for children whose change the chip cannot see. */
    popKey?: string | number;
    class?: string;
    ondelete?: DeleteHandler;
    children?: Snippet;
  };

  let {
    label = undefined,
    color = "gray",
    theme = "soft",
    icon = undefined,
    popKey = undefined,
    class: classes = "",
    ondelete = undefined,
    children
  }: Props = $props();

  let chip_element: HTMLDivElement | undefined = $state();
  let shown_appearance: string | null = null;

  // A cut-off label names itself whole in a Kit tooltip. A chip a Kit Tooltip wraps has that one
  // instead: the two would show at once.
  const tooltip_context = getTooltipContext();

  let is_in_tooltip = $derived(tooltip_context?.has_tooltip ?? false);

  // A chip already on screen pops when its label, color or popKey changes; its first render does not.
  $effect(() => {
    const appearance = `${label ?? ""}\u0000${color}\u0000${theme}\u0000${popKey ?? ""}`;
    const previous_appearance = shown_appearance;

    shown_appearance = appearance;

    if (previous_appearance === null || previous_appearance === appearance) return;

    untrack(() => {
      if (prefersReducedMotion.current || !chip_element) return;

      const pop = readMotionTiming(chip_element, { spring: "lively" });

      chip_element.animate(
        [
          { transform: "scale(0.7)", opacity: 0 },
          { opacity: 1, offset: 0.5 },
          { transform: "scale(1)", opacity: 1 }
        ],
        { duration: pop.duration, easing: pop.css }
      );
    });
  });
</script>

<div
  bind:this={chip_element}
  class={merge(
    "group relative inline-flex h-min w-min max-w-full min-w-0 flex-nowrap rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap ring-1 ring-green-600/20 ring-inset",
    theme === "outline" ? CHIP_OUTLINE_COLORS[color] : CHIP_COLORS[color],
    classes
  )}
>
  {#if label || typeof label === "number"}
    <span
      class="inline-flex max-w-full min-w-0 flex-nowrap items-center text-nowrap whitespace-nowrap"
    >
      {#if icon}
        {@const Icon = icon}
        <Icon class="mr-1 h-3.5 w-3.5 shrink-0" />
      {/if}
      <!-- A label wider than the chip's container truncates; the full text shows on hover. -->
      {#if is_in_tooltip}
        <span class="min-w-0 truncate">{label}</span>
      {:else}
        <TitleTooltip text={String(label)} showWhenTruncated>
          {#snippet children(tooltip)}
            <span class="min-w-0 truncate" {@attach tooltip}>{label}</span>
          {/snippet}
        </TitleTooltip>
      {/if}

      {#if typeof ondelete === "function"}
        <button
          type="button"
          aria-label={`Remove ${label}`}
          class="tg-touch-chip-end ml-1 shrink-0 rounded-xs text-current hover:bg-gray-alpha-200 focus-visible:ring-focus focus-visible:ring-primary focus-visible:outline-hidden"
          onclick={ondelete}
        >
          <IconClose class="h-3 w-3 text-current" />
        </button>
      {/if}
    </span>
  {:else}
    {@render children?.()}
  {/if}
</div>
