<script lang="ts">
  import { Brackets, RotateCcw } from "@lucide/svelte";
  import Button from "#lib/ui/button/Button.svelte";
  import DropdownWrapper from "#lib/ui/dropdown/DropdownWrapper.svelte";
  import DropdownPopover from "#lib/ui/dropdown/Popover.svelte";
  import Tooltip from "#lib/ui/tooltip/Tooltip.svelte";
  import { hideDropdown, toggleDropdown } from "#lib/utils/hooks.js";
  import { app } from "#lib/utils/signals.svelte.js";
  import type { ComponentProps } from "svelte";
  import Brush from "./Brush.svelte";
  import { getChartGroup } from "./group.svelte.js";

  type BrushProps = ComponentProps<typeof Brush>;
  type BrushLayer = Pick<
    BrushProps,
    | "data"
    | "x"
    | "y"
    | "z"
    | "colors"
    | "lineColors"
    | "barColors"
    | "scatterColors"
    | "curve"
    | "stackData"
    | "bucketInterval"
  >;
  type Props = BrushProps & {
    layers?: BrushLayer[];
    label?: string;
    description?: string;
    selectionLabel?: string;
    isCustom?: boolean;
    isDisabled?: boolean;
    onreset?: () => void;
    class?: string;
  };
  let {
    layers = [],
    label = "Time range",
    description = "",
    selectionLabel,
    isCustom,
    isDisabled = false,
    onreset,
    class: classes = "",
    startAt = $bindable(),
    endAt = $bindable(),
    onselect,
    ...brushProps
  }: Props = $props();
  let custom = $derived(
    isCustom ??
      Boolean(
        startAt &&
        endAt &&
        (!brushProps.xMin ||
          !brushProps.xMax ||
          Number(startAt) !== Number(brushProps.xMin) ||
          Math.abs(Number(endAt) - Number(brushProps.xMax)) > 1)
      )
  );
  let caption = $derived(
    selectionLabel ??
      (startAt && endAt ? `${startAt.toLocaleString()} to ${endAt.toLocaleString()}` : "Full range")
  );
  const id = $props.id();
  const trigger_id = `${id}-range-trigger`;
  const popover_id = `${id}-range-popover`;
  let open = $derived(app.dropdownId === id);

  // Inside a card the popover opens over that card: right-aligned to the button, inset from the
  // card's left edge as far as the button is from its right, at most 48rem, and it follows the
  // card's width while open. A card too narrow for a usable brush opens it across the screen.
  const MAX_POPOVER_WIDTH_PX = 768;
  const MIN_CARD_POPOVER_WIDTH_PX = 400;
  const card_group = getChartGroup();
  let card_popover_width = $state<number | null>(null);

  function fitToCard() {
    const trigger = document.getElementById(trigger_id);
    const card = card_group ? document.getElementById(card_group.id) : null;

    if (!trigger || !card) {
      card_popover_width = null;
      return;
    }

    const card_rect = card.getBoundingClientRect();
    const inset = card_rect.right - trigger.getBoundingClientRect().right;
    const width = Math.min(card_rect.width - inset * 2, MAX_POPOVER_WIDTH_PX);

    card_popover_width = width >= MIN_CARD_POPOVER_WIDTH_PX ? width : null;
  }

  $effect(() => {
    if (!open || !card_group) return;

    const card = document.getElementById(card_group.id);

    if (!card) return;

    const observer = new ResizeObserver(() => fitToCard());

    observer.observe(card);
    return () => observer.disconnect();
  });

  function toggle() {
    if (!open) fitToCard();

    toggleDropdown(id);
  }
  function reset() {
    if (onreset) onreset();
    else {
      startAt = endAt = undefined;
      onselect?.(undefined, undefined);
    }

    hideDropdown(id);
  }
</script>

<div class="range-control {classes}">
  <DropdownWrapper {id} class="shrink-0">
    <Button
      id={trigger_id}
      icon={Brackets}
      theme="outline"
      size="small"
      class="w-fit flex-none focus-visible:ring-focus focus-visible:ring-gray-400"
      iconClass={custom ? "text-primary" : ""}
      ariaLabel={`Adjust ${label.toLowerCase()}`}
      title={`Adjust ${label.toLowerCase()}`}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-controls={popover_id}
      {isDisabled}
      onclick={toggle}
    />
    <DropdownPopover
      id={popover_id}
      role="dialog"
      aria-label={label}
      horizontalAlign={card_popover_width ? "right" : "auto"}
      width={card_popover_width ? `${card_popover_width}px` : undefined}
      class="w-[min(48rem,calc(100vw-2rem))] cursor-default p-4"
    >
      <div class="mb-3 flex items-start justify-between gap-3">
        <div class="min-w-0">
          <h3 class="text-sm font-semibold">{label}</h3>
          <p class="mt-1 text-xs text-gray-800">{caption}</p>
        </div>
        <!-- Off while the whole range shows: there is nothing to reset to. -->
        <Tooltip label={custom ? "" : `Already the whole ${label.toLowerCase()}`} class="flex-none">
          <Button
            label="Reset"
            icon={RotateCcw}
            theme="outline"
            size="small"
            class="w-fit focus-visible:ring-focus focus-visible:ring-gray-400"
            ariaLabel={`Reset ${label.toLowerCase()}`}
            isDisabled={!custom}
            onclick={reset}
          />
        </Tooltip>
      </div>
      <div class="relative">
        <!-- Each layer scales its own values, so series of different magnitudes stay readable. -->
        {#each layers as layer, index (index)}
          <div class="pointer-events-none absolute inset-x-0 top-0 opacity-60" aria-hidden="true">
            <Brush {...layer} xMin={brushProps.xMin} xMax={brushProps.xMax} />
          </div>
        {/each}
        <Brush
          {...brushProps}
          showFullRange={brushProps.showFullRange ?? true}
          bind:startAt
          bind:endAt
          {onselect}
        />
      </div>
      {#if description}<p class="mt-2 text-xs text-gray-700">{description}</p>{/if}
    </DropdownPopover>
  </DropdownWrapper>
</div>

<style>
  .range-control {
    flex-shrink: 0;
  }
</style>
