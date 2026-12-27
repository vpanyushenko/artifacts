<script lang="ts">
  import { tick } from "svelte";
  import { fade } from "svelte/transition";
  import { Button } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import MonthStrip from "./MonthStrip.svelte";

  type CalendarProps = {
    class?: string;
    /** Default is `"days"` */
    view?: "days" | "months" | "years";
    /** Default is `["days", "months", "years"]` */
    allowedViews?: ("days" | "months" | "years")[];
    /** Default is `6` */
    rows?: number;
    value?: Date;
    /** Default is `true` */
    hidePopoverOnDateSelection?: boolean;
    /** Default is `false` */
    isFocused?: boolean;
    /** The earliest day that can be picked; earlier days show disabled and the keys stop at it. */
    min?: Date;
    /** The latest day that can be picked; later days show disabled and the keys stop at it. */
    max?: Date;
  };

  let {
    class: classes = "",
    rows = 6,
    value = $bindable(),
    view = $bindable("days"),
    allowedViews = ["days", "months", "years"],
    hidePopoverOnDateSelection = true,
    isFocused = false,
    min = undefined,
    max = undefined
  }: CalendarProps = $props();

  // Days compare as local YYYY-MM-DD keys, which sort as dates do.
  let min_key = $derived(min ? formatLocalDateString(min) : "");
  let max_key = $derived(max ? formatLocalDateString(max) : "");

  const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];
  const MONTHS_IN_YEAR = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec"
  ];

  const today = new Date();
  const today_datetime = formatLocalDateString(today);

  // The calendar opens on the value's day, or today without one, moved into the range: a typed day
  // past max opens on max, so the month it shows holds the day that takes focus. Without a value
  // that is the nearest day it allows, such as tomorrow when today is before min.
  function readOpeningDay() {
    const day = value ?? today;

    return clampToRange(new Date(day.getFullYear(), day.getMonth(), day.getDate()));
  }

  let current_date = $derived(readOpeningDay());
  let string_value = $derived(value ? formatLocalDateString(value) : undefined);
  let active_date = $derived(readOpeningDay());
  let active_datetime = $derived(formatLocalDateString(active_date));

  let root: HTMLDivElement | undefined = $state();
  let month_strip: MonthStrip | undefined = $state();
  let year_strip: MonthStrip | undefined = $state();

  let year = $derived(current_date.getFullYear());
  // Months count from year 0, so one more is the next month in any month.
  let month_index = $derived(year * 12 + current_date.getMonth());
  // The month or year nearest the middle while a swipe moves them, which the heading names and the
  // arrows go from.
  let passing_month: number | undefined = $state();
  let passing_year: number | undefined = $state();
  let heading_month = $derived(passing_month ?? month_index);
  let heading_year = $derived(passing_year ?? year);
  let heading_label = $derived(
    `${readMonthStart(heading_month).toLocaleString("default", { month: "long" })} ${Math.floor(heading_month / 12)}`
  );

  function readMonthStart(month: number) {
    return new Date(Math.floor(month / 12), month % 12, 1);
  }

  /** A month's days, with the days beside them that fill its first and last weeks. */
  function readDays(month: number) {
    const first = readMonthStart(month);
    const first_day_of_week = first.getDay();
    const days_in_month = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const weeks = Math.max(rows, Math.ceil((first_day_of_week + days_in_month) / 7));

    return Array.from({ length: weeks * 7 }, (_, index) => {
      const date = new Date(first.getFullYear(), first.getMonth(), index - first_day_of_week + 1);

      return {
        day: date.getDate(),
        datetime: formatLocalDateString(date),
        is_in_month: date.getMonth() === first.getMonth()
      };
    });
  }

  function formatLocalDateString(date: Date) {
    const year = date.getFullYear();
    const month = `${date.getMonth() + 1}`.padStart(2, "0");
    const day = `${date.getDate()}`.padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

  function moveViewUp() {
    month_strip?.land();

    if (allowedViews.includes("months")) view = "months";
  }

  function isBeforeMin(date: Date) {
    return min_key !== "" && formatLocalDateString(date) < min_key;
  }

  function isAfterMax(date: Date) {
    return max_key !== "" && formatLocalDateString(date) > max_key;
  }

  function isOutsideRange(date_string: string) {
    return (min_key !== "" && date_string < min_key) || (max_key !== "" && date_string > max_key);
  }

  // A month or year wholly outside the range cannot be reached.
  function isMonthReachable(month: number) {
    const last_day = new Date(Math.floor(month / 12), (month % 12) + 1, 0);

    return !isBeforeMin(last_day) && !isAfterMax(readMonthStart(month));
  }

  function isYearReachable(year: number) {
    return !isBeforeMin(new Date(year, 11, 31)) && !isAfterMax(new Date(year, 0, 1));
  }

  // A day past either end of the range becomes that end, so the keys stop at the edge.
  function clampToRange(date: Date) {
    if (min && isBeforeMin(date)) return new Date(min.getFullYear(), min.getMonth(), min.getDate());
    if (max && isAfterMax(date)) return new Date(max.getFullYear(), max.getMonth(), max.getDate());

    return date;
  }

  function selectDate(date_string: string) {
    if (isOutsideRange(date_string)) return;

    const [year, month, day] = date_string.split("-").map(Number);
    const selected_date = new Date(year, month - 1, day);

    active_date = selected_date;
    current_date = new Date(selected_date);
    value = selected_date;
  }

  /** The active day's number in another month, or that month's last day when it is shorter. */
  function readActiveDayIn(month: number) {
    const first = readMonthStart(month);
    const last_day = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();

    return new Date(
      first.getFullYear(),
      first.getMonth(),
      Math.min(active_date.getDate(), last_day)
    );
  }

  function showMonth(month: number) {
    if (!isMonthReachable(month)) return;

    active_date = clampToRange(readActiveDayIn(month));
    current_date = readMonthStart(month);
  }

  // Pressed while a swipe still slides, an arrow goes on from the month it slides to.
  function moveVisibleMonth(offset: -1 | 1) {
    month_strip?.land();
    showMonth(month_index + offset);
  }

  function showYear(year: number) {
    if (isYearReachable(year)) current_date = new Date(year, current_date.getMonth());
  }

  function moveVisibleYear(offset: -1 | 1) {
    year_strip?.land();
    showYear(year + offset);
  }

  // A month picked in the months view.
  function pickMonth(month: number) {
    if (!isMonthReachable(month)) return;

    if (!allowedViews.includes("days")) {
      value = readMonthStart(month);
      return;
    }

    view = "days";
    active_date = clampToRange(readActiveDayIn(month));
    current_date = new Date(active_date);
  }

  function moveActiveDate(day_offset: number) {
    const next_active_date = new Date(active_date);

    next_active_date.setDate(next_active_date.getDate() + day_offset);

    return moveActiveTo(next_active_date);
  }

  async function moveActiveTo(date: Date) {
    active_date = clampToRange(date);
    current_date = new Date(active_date);

    await tick();
    focusActiveDay();
  }

  // Left alone when it has focus already, so a swipe never scrolls the popover under the pointer.
  function focusActiveDay() {
    const active_button = root?.querySelector<HTMLButtonElement>(
      `button[data-date="${active_datetime}"]`
    );

    if (active_button !== document.activeElement) active_button?.focus();
  }

  function handleDayKeydown(event: KeyboardEvent) {
    const offsets = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7
    };

    month_strip?.land();

    const offset = offsets[event.key as keyof typeof offsets];

    // Home and End go to the start and end of the week, Page Up and Page Down a month back and on,
    // every move stopping at the range's edge.
    if (offset) {
      event.preventDefault();
      moveActiveDate(offset);
    } else if (event.key === "Home") {
      event.preventDefault();
      moveActiveDate(-active_date.getDay());
    } else if (event.key === "End") {
      event.preventDefault();
      moveActiveDate(6 - active_date.getDay());
    } else if (event.key === "PageUp" || event.key === "PageDown") {
      event.preventDefault();
      moveActiveTo(readActiveDayIn(month_index + (event.key === "PageUp" ? -1 : 1)));
    }
  }

  $effect(() => {
    if (!isFocused || view !== "days") return;

    void active_datetime;

    tick().then(focusActiveDay);
  });
</script>

<!-- A month's neighbours are drawn for a swipe to bring in: a picture, so only the shown month
     carries its dates and takes Tab. -->
{#snippet daysPanel(month: number, is_shown: boolean)}
  {@const days = readDays(month)}
  <div
    class="isolate grid grid-cols-7 gap-px rounded-lg bg-gray-200 text-sm shadow-sm ring-1 ring-gray-200"
  >
    {#each days as { day, datetime, is_in_month }, index (index)}
      {@const is_outside = isOutsideRange(datetime)}
      {@const is_today = datetime === today_datetime}
      <button
        data-date={is_shown ? datetime : undefined}
        tabindex={is_shown && active_datetime === datetime ? 0 : -1}
        aria-pressed={string_value === datetime}
        aria-disabled={is_outside ? "true" : undefined}
        onkeydown={handleDayKeydown}
        onclick={(event) => {
          event.preventDefault();
          selectDate(datetime);
        }}
        type="button"
        class:js-tg-nohide-dropdown={is_outside || hidePopoverOnDateSelection !== true}
        class={merge(
          "tg-touch-row tg-touch-day py-1.5 focus:z-10",
          is_outside ? "cursor-not-allowed opacity-50" : "hover:bg-hover",
          string_value === datetime ? "bg-primary text-white" : "text-gray-1000",
          "focus:outline-hidden focus-visible:ring-focus focus-visible:ring-primary"
        )}
        class:rounded-tl-lg={index === 0}
        class:rounded-tr-lg={index === 6}
        class:rounded-bl-lg={index === days.length - 7}
        class:rounded-br-lg={index === days.length - 1}
        class:font-bold={is_today}
        class:bg-background-200={is_today}
        class:bg-background-100={is_in_month}
        class:text-gray-1000={is_in_month}
        class:text-gray-600={!is_in_month}
      >
        <time
          datetime={is_shown ? datetime : undefined}
          class="mx-auto flex h-7 w-7 items-center justify-center rounded-full">{day}</time
        >
      </button>
    {/each}
  </div>
{/snippet}

{#snippet monthsPanel(panel_year: number, is_shown: boolean)}
  <div
    class="isolate grid grid-cols-3 gap-px rounded-lg bg-gray-200 text-sm shadow-sm ring-1 ring-gray-200"
  >
    {#each MONTHS_IN_YEAR as MONTH, index (MONTH)}
      {@const is_month_outside = !isMonthReachable(panel_year * 12 + index)}
      {@const is_this_month = today.getMonth() === index && today.getFullYear() === panel_year}
      <button
        tabindex={is_shown ? 0 : -1}
        aria-disabled={is_month_outside ? "true" : undefined}
        onclick={(event) => {
          event.preventDefault();
          pickMonth(panel_year * 12 + index);
        }}
        type="button"
        class={[
          "tg-touch-row py-1.5 text-gray-1000 focus:z-10",
          is_month_outside ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:bg-hover"
        ]}
        class:js-tg-nohide-dropdown={is_month_outside || allowedViews.includes("days")}
        class:rounded-tl-lg={index === 0}
        class:rounded-tr-lg={index === 2}
        class:rounded-bl-lg={index === 9}
        class:rounded-br-lg={index === 11}
        class:bg-background-200={is_this_month}
        class:bg-background-100={!is_this_month}
        class:bg-primary={current_date.getMonth() === index}
      >
        <time
          datetime={is_shown ? new Date(panel_year, index).toISOString() : undefined}
          class="mx-auto flex h-7 w-7 items-center justify-center rounded-full">{MONTH}</time
        >
      </button>
    {/each}
  </div>
{/snippet}

<div
  bind:this={root}
  class={merge(
    "tg-touch-calendar touch-pan-y touch-pinch-zoom text-center lg:col-start-8 lg:col-end-13 lg:row-start-1 xl:col-start-9",
    classes
  )}
>
  {#if view === "days"}
    <div class="tg-touch-tight flex items-center text-gray-900">
      <Button
        type="button"
        class="js-tg-nohide-dropdown"
        theme="outline"
        size="small"
        icon="left"
        ariaLabel="Previous month"
        isDisabled={!isMonthReachable(heading_month - 1)}
        onclick={(event) => {
          event.preventDefault();
          moveVisibleMonth(-1);
        }}
      />
      <button
        class="js-tg-nohide-dropdown tg-touch-target flex-auto rounded-md text-sm font-semibold focus:outline-hidden focus-visible:ring-focus focus-visible:ring-primary"
        onclick={moveViewUp}>{heading_label}</button
      >
      <Button
        type="button"
        class="js-tg-nohide-dropdown"
        theme="outline"
        size="small"
        icon="right"
        ariaLabel="Next month"
        isDisabled={!isMonthReachable(heading_month + 1)}
        onclick={(event) => {
          event.preventDefault();
          moveVisibleMonth(1);
        }}
      />
    </div>
    <div class="mt-6 grid grid-cols-7 text-xs leading-6 text-gray-500">
      {#each WEEKDAYS as weekday, index (index)}
        <div>{weekday}</div>
      {/each}
    </div>
    <div class="flow-root pt-2">
      <MonthStrip
        bind:this={month_strip}
        bind:passing={passing_month}
        index={month_index}
        isReachable={isMonthReachable}
        onsettle={showMonth}
        panel={daysPanel}
      />
    </div>
  {:else if view === "months"}
    <div class="tg-touch-tight flex items-center text-gray-900">
      <Button
        type="button"
        class="js-tg-nohide-dropdown"
        theme="outline"
        size="small"
        icon="left"
        ariaLabel="Previous year"
        isDisabled={!isYearReachable(heading_year - 1)}
        onclick={(event) => {
          event.preventDefault();
          moveVisibleYear(-1);
        }}
      />
      <span
        class="js-tg-nohide-dropdown pointer-events-none flex-auto cursor-default text-sm font-semibold"
        >{heading_year}</span
      >
      <Button
        type="button"
        class="js-tg-nohide-dropdown"
        theme="outline"
        size="small"
        icon="right"
        ariaLabel="Next year"
        isDisabled={!isYearReachable(heading_year + 1)}
        onclick={(event) => {
          event.preventDefault();
          moveVisibleYear(1);
        }}
      />
    </div>
    <div in:fade class="flow-root pt-2">
      <MonthStrip
        bind:this={year_strip}
        bind:passing={passing_year}
        index={year}
        isReachable={isYearReachable}
        onsettle={showYear}
        panel={monthsPanel}
      />
    </div>
  {:else if view === "years"}
    <p>Years</p>
  {/if}
</div>
