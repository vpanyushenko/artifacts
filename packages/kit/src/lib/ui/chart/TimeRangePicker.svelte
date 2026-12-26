<script lang="ts">
  import { DateTime } from "luxon";
  import { merge } from "../../utils/css.js";
  import { app } from "../../utils/signals.svelte.js";
  import Button from "../button/Button.svelte";
  import CardBody from "../card/Body.svelte";
  import Card from "../card/Card.svelte";
  import CardFooter from "../card/Footer.svelte";
  import CardHeader from "../card/Header.svelte";
  import Divider from "../dividers/Divider.svelte";
  import DropdownWrapper from "../dropdown/DropdownWrapper.svelte";
  import Menu from "../dropdown/Menu.svelte";
  import MenuItem from "../dropdown/MenuItem.svelte";
  import DropdownPopover from "../dropdown/Popover.svelte";
  import Form from "../form/Form.svelte";
  import Input from "../input/Input.svelte";
  import HStack from "../stack/HStack.svelte";
  import VStack from "../stack/VStack.svelte";
  import type { ChartTimeRangePickerProps } from "./chart.d.ts";
  import { readDayStart, readNextDay } from "./timeRangeDays.js";

  let {
    startAt,
    endAt,
    label,
    isCustom,
    timezone = "local",
    presets,
    defaultValue,
    onpreset,
    oncustom,
    onopen,
    isOpen: is_open = $bindable(false),
    size = "medium",
    hasTime = true,
    max
  }: ChartTimeRangePickerProps = $props();

  // The button reads as a FilterBar's Filter button at each size, so the two match side by side in
  // a header.
  const TRIGGER_SIZE_CLASSES = { small: "px-2 text-xs", medium: "", large: "px-4 text-base" };

  // A small picker's custom range is small too, its fields a small Button's height; a large one
  // keeps the standard form.
  let form_size: "small" | "medium" = $derived(size === "small" ? "small" : "medium");

  const picker_id = $props.id();
  const form_id = `${picker_id}-form`;
  const from_date_id = `${picker_id}-from-date`;
  const from_time_id = `${picker_id}-from-time`;
  const to_date_id = `${picker_id}-to-date`;
  const to_time_id = `${picker_id}-to-time`;

  // The latest day as a calendar day in `timezone`, and as the local midnight a calendar compares
  // its own days against.
  let max_day = $derived(max ? DateTime.fromJSDate(max).setZone(timezone).toISODate() : null);
  let max_calendar_day = $derived(max_day ? DateTime.fromISO(max_day).toJSDate() : undefined);

  let is_editing = $state(false);
  let from_date: Date | string | undefined = $state();
  let to_date: Date | string | undefined = $state();
  let from_time = $state("");
  let to_time = $state("");
  let error = $state("");

  function togglePicker() {
    is_editing = false;
    is_open = !is_open;

    if (is_open) onopen?.();
  }

  function showPresets() {
    error = "";
    is_editing = false;
  }

  function editRange() {
    const from = DateTime.fromJSDate(startAt).setZone(timezone);
    // A range of whole days ends at the midnight after its last day, which is the day before.
    const to = DateTime.fromJSDate(endAt)
      .setZone(timezone)
      .minus({ milliseconds: hasTime ? 0 : 1 });

    from_date = from.toISODate() ?? "";
    to_date = to.toISODate() ?? "";
    from_time = from.toFormat("HH:mm");
    to_time = to.toFormat("HH:mm");
    error = "";
    is_editing = true;
  }

  function readDayKey(day: Date | string | undefined) {
    return day instanceof Date ? DateTime.fromJSDate(day).toISODate() : day;
  }

  function parseBoundary(day: Date | string | undefined, time: string) {
    const date = readDayKey(day);

    if (!date || !/^\d{2}:\d{2}$/.test(time)) return null;

    const value = DateTime.fromFormat(`${date} ${time}`, "yyyy-MM-dd HH:mm", { zone: timezone });

    if (!value.isValid || value.toFormat("yyyy-MM-dd HH:mm") !== `${date} ${time}`) return null;

    return value;
  }

  // A range the fields already rule out, said under the field at fault as it is typed: a day past
  // max, or an end before the start. Apply stays off until it is fixed. A date or time still being
  // typed is no error until Apply.
  let range_problem: { field: "from" | "to"; message: string } | null = $derived.by(() => {
    // Day keys sort as the days do.
    const from_day = readDayKey(from_date) ?? "";
    const to_day = readDayKey(to_date) ?? "";

    if (max_day && (from_day > max_day || to_day > max_day)) {
      const latest = DateTime.fromISO(max_day).toLocaleString(DateTime.DATE_MED);
      const field = from_day > max_day ? "from" : "to";
      let side = field === "from" ? "start" : "end";

      if (!hasTime) side = field === "from" ? "first day" : "last day";

      return { field, message: `The ${side} can't be after ${latest}.` };
    }

    if (!from_day || !to_day) return null;

    if (!hasTime) {
      return to_day < from_day
        ? { field: "to", message: "The last day can't be before the first." }
        : null;
    }

    const start = parseBoundary(from_date, from_time);
    const end = parseBoundary(to_date, to_time);
    const is_end_first =
      to_day < from_day || Boolean(start && end && start.toMillis() >= end.toMillis());

    return is_end_first ? { field: "to", message: "The end must be after the start." } : null;
  });

  // A date field's calendar opens under its field, over the problem line below it (Date names its
  // calendar's dropdown after the field). The line waits, keeping its room, until the calendar
  // closes.
  let calendar_field: "from" | "to" | null = $derived.by(() => {
    if (app.dropdownId === `${from_date_id}-dropdown`) return "from";
    if (app.dropdownId === `${to_date_id}-dropdown`) return "to";

    return null;
  });

  function applyRange() {
    if (range_problem) return;

    const from_day = readDayKey(from_date) ?? "";
    const to_day = readDayKey(to_date) ?? "";
    // Whole days run from the first day's first instant to the first instant of the day after the
    // last, whatever the clock reads then: a day whose clock skips midnight still starts.
    let start = readDayStart(from_day, timezone);
    let end = readDayStart(to_day, timezone) && readDayStart(readNextDay(to_day), timezone);

    if (hasTime) {
      start = parseBoundary(from_date, from_time);
      end = parseBoundary(to_date, to_time);
    }

    if (!start || !end) {
      error = hasTime
        ? "Enter valid dates and times in 24-hour format (HH:mm)."
        : "Enter valid dates.";

      return;
    }

    oncustom(start.toJSDate(), end.toJSDate());
    is_open = false;
  }
</script>

<!-- Under its row, said as it is typed. -->
{#snippet rangeProblem(field: "from" | "to", problem_id: string)}
  {#if range_problem?.field === field}
    <p
      id={problem_id}
      role="alert"
      class={[
        "text-red-800",
        form_size === "small" ? "text-xs" : "text-sm",
        calendar_field === field ? "invisible" : ""
      ]}
      data-range-problem={field}
    >
      {range_problem.message}
    </p>
  {/if}
{/snippet}

<DropdownWrapper id={picker_id} class="min-w-0">
  <Button
    ariaLabel={`Time range: ${label}`}
    aria-haspopup="menu"
    aria-expanded={is_open}
    theme="outline"
    icon="calendar"
    {label}
    {size}
    class={merge("max-w-full", TRIGGER_SIZE_CLASSES[size])}
    onclick={togglePicker}
  />
  <!-- The presets are a menu, which Tab leaves and closes, as any menu button's; the custom range is
  a form, a dialog that stays open while Tab moves through its fields. -->
  <DropdownPopover
    bind:isOpen={is_open}
    role={is_editing ? "dialog" : "presentation"}
    aria-label={is_editing ? "Custom time range" : undefined}
    class={is_editing ? "cursor-default p-0" : "cursor-default"}
  >
    {#if is_editing}
      <Card class="ring-0">
        <CardHeader size={form_size}>
          <HStack class="w-full min-w-0 items-center gap-3">
            <Button
              icon="chevronLeft"
              theme="outline"
              size={form_size}
              ariaLabel="Back to time range presets"
              class="js-tg-nohide-dropdown shrink-0"
              onclick={showPresets}
            />
            <VStack class="h-auto min-w-0 gap-0">
              <h2
                class={[
                  "truncate leading-6 font-semibold text-gray-1000",
                  form_size === "small" ? "text-sm" : "text-base"
                ]}
              >
                Custom range
              </h2>
              <p class={["truncate", form_size === "small" ? "text-xs" : ""]}>
                {DateTime.now().setZone(timezone).zoneName ?? timezone}{hasTime
                  ? " · 24-hour time"
                  : ""}
              </p>
            </VStack>
          </HStack>
        </CardHeader>
        <CardBody>
          <Form
            id={form_id}
            class={merge("max-w-full", form_size === "small" ? "space-y-3 w-72" : "space-y-4 w-80")}
            hideDropdownOnSubmit={false}
            onsubmit={applyRange}
          >
            <VStack class="h-auto gap-3">
              <VStack class="h-auto gap-1">
                <HStack class="w-full items-start gap-3">
                  <VStack class="h-auto min-w-0 flex-1">
                    <Input
                      id={from_date_id}
                      label="From date"
                      type="date"
                      controlSize={form_size}
                      bind:value={from_date}
                      max={max_calendar_day}
                      isFocused
                      aria-invalid={range_problem?.field === "from" ? "true" : "false"}
                      aria-describedby={range_problem?.field === "from"
                        ? `${from_date_id}-problem`
                        : undefined}
                    />
                  </VStack>
                  {#if hasTime}
                    <VStack class="h-auto w-20 shrink-0">
                      <Input
                        id={from_time_id}
                        label="From time"
                        controlSize={form_size}
                        bind:value={from_time}
                        placeholder="HH:mm"
                      />
                    </VStack>
                  {/if}
                </HStack>
                {@render rangeProblem("from", `${from_date_id}-problem`)}
              </VStack>
              <VStack class="h-auto gap-1">
                <HStack class="w-full items-start gap-3">
                  <VStack class="h-auto min-w-0 flex-1">
                    <Input
                      id={to_date_id}
                      label="To date"
                      type="date"
                      controlSize={form_size}
                      bind:value={to_date}
                      max={max_calendar_day}
                      aria-invalid={range_problem?.field === "to" ? "true" : "false"}
                      aria-describedby={range_problem?.field === "to"
                        ? `${to_date_id}-problem`
                        : undefined}
                    />
                  </VStack>
                  {#if hasTime}
                    <VStack class="h-auto w-20 shrink-0">
                      <Input
                        id={to_time_id}
                        label="To time"
                        controlSize={form_size}
                        bind:value={to_time}
                        placeholder="HH:mm"
                      />
                    </VStack>
                  {/if}
                </HStack>
                {@render rangeProblem("to", `${to_date_id}-problem`)}
              </VStack>
            </VStack>
            {#if error && !range_problem}
              <p role="alert" class="text-sm text-red-800">{error}</p>
            {/if}
          </Form>
        </CardBody>
        <CardFooter size={form_size}>
          <HStack class="w-full justify-between">
            <Button
              label="Cancel"
              theme="outline"
              size={form_size}
              class="js-tg-nohide-dropdown w-auto flex-1"
              onclick={() => (is_open = false)}
            />
            <Button
              label="Apply"
              type="submit"
              form={form_id}
              theme="solid"
              size={form_size}
              isDisabled={Boolean(range_problem)}
              class="js-tg-nohide-dropdown w-auto flex-1"
            />
          </HStack>
        </CardFooter>
      </Card>
    {:else}
      <!-- One pick among the presets and a custom range, so each row is a picked MenuItem. Its rows
      sit 4px apart, as the playback speed menu's beside it do. -->
      <Menu aria-label="Time ranges" class="min-w-60 gap-1">
        {#each presets as preset (preset.value)}
          <MenuItem
            label={preset.label}
            caption={preset.value === defaultValue ? "Default" : undefined}
            isPicked={!isCustom && label === preset.label}
            onclick={() => {
              onpreset(preset);
              is_open = false;
            }}
          />
        {/each}
        <Divider />
        <MenuItem
          label="Custom range"
          isPicked={isCustom}
          class="js-tg-nohide-dropdown"
          onclick={(event) => {
            event.preventDefault();
            editRange();
          }}
        />
      </Menu>
    {/if}
  </DropdownPopover>
</DropdownWrapper>
