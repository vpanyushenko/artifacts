<script lang="ts">
  import { RollingNumber } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { IconMinus, IconPlus } from "../icons/index.js";
  import { adjustStepperValue, canAdjustStepperValue } from "../input/stepper.js";

  type Props = {
    label: string;
    value: number;
    min?: number;
    max?: number;
    step?: number;
    units?: string;
    isDisabled?: boolean;
    onchange?: (value: number) => void;
    class?: string;
  };

  let {
    label,
    value = $bindable(),
    min = undefined,
    max = undefined,
    step = 1,
    units = "",
    isDisabled = false,
    onchange = undefined,
    class: classes = ""
  }: Props = $props();

  const can_decrease = $derived(
    !isDisabled && canAdjustStepperValue({ value, direction: -1, min, max, step })
  );
  const can_increase = $derived(
    !isDisabled && canAdjustStepperValue({ value, direction: 1, min, max, step })
  );

  function applyStep(direction: -1 | 1) {
    if (isDisabled) return;

    const next_value = adjustStepperValue({ value, direction, min, max, step });

    if (next_value === undefined || Object.is(next_value, value)) return;

    value = next_value;
    onchange?.(next_value);
  }

  // − and + step the row, with or without Shift: Shift+− arrives as _ and = is + without Shift. The
  // arrows stay the menu's, so the row is reached and left like any other, and in a sublist ← goes
  // back. Taken here first, the key reaches the menu already handled.
  function stepFromKey(event: KeyboardEvent) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    let direction: -1 | 1 | null = null;

    if (["+", "="].includes(event.key)) direction = 1;
    if (["-", "_"].includes(event.key)) direction = -1;
    if (direction === null) return;

    event.preventDefault();
    applyStep(direction);
  }

  // A click on the drawn − or + steps; anywhere on the row it is taken, so the menu stays open.
  function stepFromClick(event: MouseEvent) {
    event.preventDefault();

    if (!(event.target instanceof Element)) return;
    if (event.target.closest("[data-menu-stepper-decrease]")) applyStep(-1);
    if (event.target.closest("[data-menu-stepper-increase]")) applyStep(1);
  }
</script>

<!-- The menu stays open while the value changes, as it does for a MenuSwitch. A spinbutton is not
allowed in a menu, and a button inside the row's button is invalid, so the row is a menu item that
says its value and − and + are drawn in it. -->
<button
  type="button"
  role="menuitem"
  tabindex="-1"
  aria-label={`${label}: ${value}${units ? ` ${units}` : ""}`}
  aria-keyshortcuts="- +"
  aria-disabled={isDisabled ? "true" : undefined}
  class={merge(
    "tg-touch-row flex h-9 w-full shrink-0 cursor-default items-center justify-between gap-3 rounded-md pr-1.5 pl-3 text-left text-sm font-semibold text-gray-1000 transition-colors hover:bg-hover focus-visible:outline-hidden",
    isDisabled ? "cursor-not-allowed opacity-50" : "",
    classes
  )}
  data-menu-stepper
  onkeydown={stepFromKey}
  onclick={stepFromClick}
>
  <span class="min-w-0 truncate">{label}</span>
  <span
    aria-hidden="true"
    class="flex h-7 shrink-0 items-center overflow-hidden rounded-md bg-gray-100 font-normal shadow-xs ring-1 ring-gray-400 ring-inset"
  >
    <span
      class={[
        "flex h-7 w-7 items-center justify-center border-r border-gray-300 transition-colors",
        can_decrease ? "cursor-pointer hover:bg-gray-alpha-200" : "opacity-40"
      ]}
      data-menu-stepper-decrease
    >
      <IconMinus class="h-3.5 w-3.5 text-gray-1000" />
    </span>
    <span class="flex min-w-16 items-center justify-center gap-1 px-2 tabular-nums">
      <RollingNumber {value} />
      {#if units}<span class="text-gray-900">{units}</span>{/if}
    </span>
    <span
      class={[
        "flex h-7 w-7 items-center justify-center border-l border-gray-300 transition-colors",
        can_increase ? "cursor-pointer hover:bg-gray-alpha-200" : "opacity-40"
      ]}
      data-menu-stepper-increase
    >
      <IconPlus class="h-3.5 w-3.5 text-gray-1000" />
    </span>
  </span>
</button>
