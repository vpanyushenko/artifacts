<script lang="ts">
  import { untrack } from "svelte";
  import { Button } from "../../index.js";
  import MonthStrip from "../calendar/MonthStrip.svelte";
  import { startOfDay } from "./filter-values.js";

  type Props = {
    mode: "single" | "range";
    from?: Date;
    to?: Date;
    onpick: (from: Date, to?: Date) => void;
  };

  // One month of square days that picks a day, or a range: the first click sets the start and the
  // second the end, the days between shading as the pointer moves. The last click applies.
  let { mode, from = undefined, to = undefined, onpick }: Props = $props();

  const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];
  // Six weeks whatever the month, so a swipe never changes the calendar's height under the pointer.
  const DAYS_SHOWN = 42;
  const uid = $props.id();
  const today_time = startOfDay(new Date()).getTime();
  // The calendar opens on the picked day; a later pick closes it, so the props are read once.
  const initial_day = untrack(() => from) ?? new Date();

  let strip: MonthStrip | undefined = $state();
  let month_index = $state(readMonthIndex(initial_day));
  // The month nearest the middle while a swipe moves them, which the heading names.
  let passing_month: number | undefined = $state();
  // The first end of a range waits here until the second click.
  let start: Date | undefined = $state();
  let hovered: Date | undefined = $state();
  let active = $state(startOfDay(initial_day));

  let month_label = $derived(
    readMonthStart(passing_month ?? month_index).toLocaleDateString("en-US", {
      month: "long",
      year: "numeric"
    })
  );
  // What shows as picked: the range being drawn, else the one passed in.
  let range_start = $derived(start ?? from);
  let range_end = $derived.by(() => {
    if (start) return hovered && mode === "range" ? hovered : start;

    return to ?? from;
  });
  let start_time = $derived(range_start ? startOfDay(range_start).getTime() : NaN);
  let end_time = $derived(range_end ? startOfDay(range_end).getTime() : NaN);

  /** Months count from year 0, so one more is the next month in any month. */
  function readMonthIndex(date: Date) {
    return date.getFullYear() * 12 + date.getMonth();
  }

  function readMonthStart(month: number) {
    return new Date(Math.floor(month / 12), month % 12, 1);
  }

  function readDays(month: number) {
    const first = readMonthStart(month);

    return Array.from(
      { length: DAYS_SHOWN },
      (_, index) => new Date(first.getFullYear(), first.getMonth(), index - first.getDay() + 1)
    );
  }

  // The day the keyboard enters on moves with the month, so Tab always reaches the shown days.
  function showMonth(month: number) {
    const first = readMonthStart(month);
    const last_day = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();

    month_index = month;
    active = new Date(first.getFullYear(), first.getMonth(), Math.min(active.getDate(), last_day));
  }

  // Pressed while a swipe still slides, an arrow goes on from the month it slides to.
  function moveMonth(offset: number) {
    strip?.land();
    showMonth(month_index + offset);
  }

  function pick(day: Date) {
    if (mode === "single") {
      onpick(day);
      return;
    }

    if (!start) {
      start = day;
      return;
    }

    const [first, last] = [start, day].sort((a, b) => a.getTime() - b.getTime());

    start = undefined;
    onpick(first, last);
  }

  function readDayState(day: Date) {
    const time = day.getTime();
    const is_end = time === start_time || time === end_time;
    const is_between =
      !is_end && time > Math.min(start_time, end_time) && time < Math.max(start_time, end_time);

    return { is_end, is_between };
  }

  function dayId(day: Date) {
    return `${uid}-${day.getFullYear()}-${day.getMonth()}-${day.getDate()}`;
  }

  const DAY_STEPS: Record<string, number> = {
    ArrowLeft: -1,
    ArrowRight: 1,
    ArrowUp: -7,
    ArrowDown: 7
  };

  // Arrow keys move a day or a week and Enter picks, as in a native date picker.
  function onkeydown(event: KeyboardEvent) {
    const step = DAY_STEPS[event.key];

    if (step) {
      event.preventDefault();
      strip?.land();

      const next = new Date(active);

      next.setDate(next.getDate() + step);
      active = next;
      hovered = next;
      month_index = readMonthIndex(next);

      queueMicrotask(() => document.getElementById(dayId(next))?.focus());
    } else if (event.key === "Enter") {
      event.preventDefault();
      pick(active);
    }
  }
</script>

{#snippet daysPanel(month: number, is_shown: boolean)}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="grid grid-cols-7 gap-y-0.5" {onkeydown} onpointerleave={() => (hovered = undefined)}>
    {#each readDays(month) as day, index (index)}
      {@const day_state = readDayState(day)}
      {@const is_other_month = day.getMonth() !== month % 12}
      <button
        type="button"
        id={is_shown ? dayId(day) : undefined}
        tabindex={is_shown && day.getTime() === active.getTime() ? 0 : -1}
        aria-pressed={day_state.is_end}
        class={[
          "js-tg-nohide-dropdown tg-touch-row tg-touch-day flex h-9 w-full items-center justify-center text-sm tabular-nums focus:outline-hidden focus-visible:ring-focus focus-visible:ring-primary",
          day_state.is_between && "rounded-none bg-gray-alpha-200",
          day_state.is_end
            ? "rounded-md bg-gray-1000 font-semibold text-background-100"
            : "hover:bg-hover",
          !day_state.is_end && !day_state.is_between && "rounded-md",
          !day_state.is_end && (is_other_month ? "text-gray-600" : "text-gray-1000"),
          day.getTime() === today_time &&
            !day_state.is_end &&
            "font-bold underline underline-offset-4"
        ]}
        onpointerenter={() => (hovered = day)}
        onclick={() => pick(day)}
      >
        {day.getDate()}
      </button>
    {/each}
  </div>
{/snippet}

<div
  class="tg-touch-calendar tg-touch-filter-calendar flex w-64 touch-pan-y touch-pinch-zoom flex-col gap-2"
>
  <div class="flex items-center justify-between">
    <Button
      theme="ghost"
      size="small"
      icon="chevronLeft"
      ariaLabel="Previous month"
      class="js-tg-nohide-dropdown"
      onclick={() => moveMonth(-1)}
    />
    <p class="text-sm font-semibold text-gray-1000">{month_label}</p>
    <Button
      theme="ghost"
      size="small"
      icon="chevronRight"
      ariaLabel="Next month"
      class="js-tg-nohide-dropdown"
      onclick={() => moveMonth(1)}
    />
  </div>

  <div class="grid grid-cols-7 text-center text-xs font-medium text-gray-800">
    {#each WEEKDAYS as weekday, index (index)}
      <span class="py-1">{weekday}</span>
    {/each}
  </div>

  <MonthStrip
    bind:this={strip}
    bind:passing={passing_month}
    index={month_index}
    onsettle={showMonth}
    panel={daysPanel}
  />

  {#if mode === "range"}
    <p class="text-xs text-gray-800">
      {start ? "Now pick the last day." : "Pick the first day, then the last."}
    </p>
  {/if}
</div>
