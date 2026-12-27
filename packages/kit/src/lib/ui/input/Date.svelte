<script lang="ts">
  import { untrack } from "svelte";
  import {
    app,
    Button,
    Calendar,
    DropdownPopover,
    DropdownWrapper,
    hideDropdown,
    HStack,
    Spinner,
    toggleDropdown,
    VStack
  } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { getFieldErrorDescriptionId, initFieldContext } from "./context.svelte.js";
  import FieldErrorLine from "./FieldErrorLine.svelte";
  import { attachFormReset } from "./form-reset.js";
  import type { DateInputProps } from "./types.d.ts";

  const generated_id = $props.id();

  let {
    id = `date-${generated_id}`,
    type = "date",
    defaultValue = undefined,
    value = $bindable(),
    error = $bindable(""),
    isLoading = $bindable(false),
    placeholder = undefined,
    isFocused = $bindable(false),
    isDisabled = $bindable(false),
    class: classes = "",
    view = $bindable("days"),
    allowedViews = ["days", "months", "years"],
    presets = [],
    oninput = undefined,
    controlSize = undefined,
    min = undefined,
    max = undefined,
    ...props
  }: DateInputProps = $props();

  // A text field's heights at each size, and a calendar button that keeps clear of a small field's
  // edges.
  const SIZE_STYLES = {
    small: { field: "h-6 rounded-md py-0", end: "pr-0.5", button: "h-5 w-5 min-w-5" },
    medium: { field: "h-9 rounded-md", end: "pr-2", button: "" },
    large: { field: "h-12 rounded-lg", end: "pr-2", button: "" },
    xlarge: { field: "h-14 rounded-xl px-4 text-lg sm:text-lg", end: "pr-3", button: "" }
  };

  let size_style = $derived(controlSize ? SIZE_STYLES[controlSize] : null);

  untrack(() => {
    if (value === undefined) value = defaultValue;
  });

  let element: HTMLInputElement | undefined = $state();
  const initial_id = untrack(() => id);
  const dropdown_id = `${initial_id}-dropdown`;
  const initial_placeholder = untrack(() => placeholder ?? "");

  // On its own, with no Label, the control joins the Form it sits in itself.
  const ctx = initFieldContext(() => (error = ""), {
    id: initial_id,
    value,
    error,
    placeholder: initial_placeholder,
    disabled: isDisabled,
    loading: isLoading
  });

  ctx.placeholder = initial_placeholder;
  ctx.loading = isLoading;
  ctx.disabled = isDisabled;
  ctx.loading = isLoading;
  ctx.error = ctx.error || error;
  ctx.id = ctx.id !== "elmt-" ? ctx.id : initial_id;

  $effect.pre(() => {
    ctx.error = error;
    ctx.loading = isLoading;
    ctx.disabled = isDisabled;
    ctx.value = value;
    ctx.placeholder = placeholder ?? "";
  });

  $effect(() => {
    if (isFocused && element) element.focus();
  });

  function formatDateString(date: Date | string | null | undefined) {
    if (!date) return "";

    if (typeof date === "string") {
      const match = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(date);

      if (!match) return "";

      const [, year, month, day] = match;

      return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
    }

    if (Number.isNaN(date.getTime())) return "";

    const year = date.getFullYear();
    const month = `${date.getMonth() + 1}`.padStart(2, "0");
    const day = `${date.getDate()}`.padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

  function parseLocalDateString(date_string: string) {
    const [year, month, day] = date_string.split("-").map(Number);

    return new Date(year, month - 1, day);
  }

  function getDateString() {
    return value ? formatDateString(value) : "";
  }

  // A year typed digit by digit is a whole date at each digit (0002, 0020, 0202): JavaScript reads
  // year 2 as 1902. Such a year is still being typed, and the field holds no date until its fourth
  // digit.
  function isYearBeingTyped(date_string: string) {
    return /^0\d{3}-/.test(date_string);
  }

  // The date the field itself last reported, which its text already shows, whole or half typed.
  // A part half typed (a day's first digit, a year's first three) holds no date, never the one
  // before it: an Apply pressed between the year's digits would apply the old date.
  let value_from_field: Date | undefined | null = null;

  function takeTypedDate(date_string: string) {
    const date =
      date_string && !isYearBeingTyped(date_string) ? parseLocalDateString(date_string) : undefined;

    value_from_field = date;
    value = date;
  }

  // The text first drawn; `value` set afterwards (a calendar pick, a preset, the app) reaches the
  // field below.
  const initial_date_string = untrack(getDateString);

  // Only a date set from outside is written into the field, and only when the field holds other
  // text. Svelte writes an attribute in the markup whenever it changes, and the empty date reported
  // while a part is half typed, written back, wiped everything typed.
  $effect(() => {
    const date_string = getDateString();

    if (value === value_from_field) return;
    if (element && element.value !== date_string) element.value = date_string;
  });

  function syncFormReset(input: HTMLInputElement) {
    return attachFormReset(
      input,
      () => value,
      () => (value = defaultValue),
      () => (input.value = getDateString())
    );
  }

  let default_string_value = $derived(defaultValue ? formatDateString(defaultValue) : "");
  let calendar_value = $derived.by(() => {
    const date_string = formatDateString(value);

    return date_string ? parseLocalDateString(date_string) : undefined;
  });

  function getCalendarValue() {
    return calendar_value;
  }

  function setCalendarValue(date: Date | undefined) {
    value = date;
  }

  let is_dropdown_open = $derived(app.dropdownId === dropdown_id);
  let is_unavailable = $derived(ctx.disabled || ctx.loading);
  let prev_value = $state();

  $effect(() => {
    if (is_dropdown_open && value && value !== prev_value) {
      hideDropdown(dropdown_id);
    }

    prev_value = value;
  });

  $effect(() => {
    if (is_unavailable && is_dropdown_open) {
      hideDropdown(dropdown_id);
    }
  });
</script>

<FieldErrorLine errorIcon>
  <div class="relative w-full">
    <input
      bind:this={element}
      value={initial_date_string}
      type="date"
      {id}
      name={ctx.id}
      disabled={is_unavailable}
      onclick={(event) => {
        // A click puts the caret in the month, day or year it lands on, for typing a date, and closes
        // an open calendar as any click outside it does. The calendar opens from its button, or
        // Space. A browser's own date picker never opens.
        event.preventDefault();
      }}
      onfocus={(event) => {
        event.preventDefault();
      }}
      class={merge(
        "tg-touch-tall tg-touch-text block w-full min-w-12 rounded-md border-0 bg-gray-100 py-1.5 shadow-xs ring-1 ring-gray-400 ring-inset placeholder:text-gray-800 focus:ring-1 focus:ring-gray-400 focus:ring-inset focus-visible:ring-focus focus-visible:ring-primary focus-visible:ring-inset sm:text-sm sm:leading-6",
        size_style?.field ?? "",
        ctx?.label || ctx?.custom_label ? "mt-2" : "mt-0",
        classes
      )}
      class:text-gray-800={ctx.disabled}
      class:text-gray-1000={!ctx.disabled}
      class:cursor-not-allowed={ctx.disabled}
      placeholder={ctx.placeholder || ""}
      aria-invalid={ctx.error ? "true" : "false"}
      aria-describedby={getFieldErrorDescriptionId(ctx)}
      class:text-red-800={ctx.error}
      class:ring-red-800={ctx.error}
      class:focus:ring-red-800={ctx.error}
      class:focus-visible:ring-red-500={ctx.error}
      defaultValue={default_string_value}
      {...props}
      {@attach syncFormReset}
      onkeydown={(event) => {
        if (event.key === " " && !is_unavailable) {
          event.preventDefault();
          toggleDropdown(dropdown_id);
        }
      }}
      oninput={(event) => {
        if (is_unavailable) return;

        takeTypedDate(event.currentTarget.value);
        oninput?.(event);
      }}
    />

    {#if ctx.loading}
      <div class="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3">
        <Spinner class="h-4 w-4 text-gray-1000"></Spinner>
      </div>
    {/if}

    {#if ctx.error}
      <div class="pointer-events-none absolute inset-y-0 right-0 flex h-full items-center pr-3">
        <svg
          class="h-5 w-5 text-red-800"
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden="true"
        >
          <path
            fill-rule="evenodd"
            d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-8-5a.75.75 0 01.75.75v4.5a.75.75 0 01-1.5 0v-4.5A.75.75 0 0110 5zm0 10a1 1 0 100-2 1 1 0 000 2z"
            clip-rule="evenodd"
          />
        </svg>
      </div>
    {:else if !ctx.loading}
      <div class={merge("absolute inset-y-0 right-0 h-full pr-2", size_style?.end ?? "")}>
        <DropdownWrapper id={dropdown_id} class="h-full items-center justify-center">
          <div class="m-0 flex h-full w-full items-center justify-center">
            <Button
              class={size_style?.button ?? ""}
              icon="calendar"
              ariaLabel="Open date picker"
              theme="ghost"
              size="small"
              isDisabled={is_unavailable}
              onclick={(event) => {
                event.preventDefault();

                if (is_unavailable) return;

                toggleDropdown(dropdown_id);
              }}
            />
          </div>

          <!-- Space in the field opens it too, so a day picked from there gives the field focus back.
             It stops at the room on the side it opens and scrolls past that, as every menu does,
             so a short window never cuts off its last row; where it fits, no scrollbar shows. -->
          <DropdownPopover
            class="-mr-2 -mb-2 overflow-y-auto"
            horizontalAlign="auto"
            opener={element}
            role="dialog"
            aria-label={ctx.label ? `${ctx.label} calendar` : "Choose date"}
          >
            <!-- No wider than the room beside its button, so at phone width its days narrow to fit
               rather than scroll sideways. Its presets show only where they fit beside the days. -->
            <HStack
              class={merge(
                Array.isArray(presets) && presets.length > 0 ? "tg-date-presets-row w-96" : "w-72",
                "max-w-full"
              )}
            >
              {#if Array.isArray(presets) && presets.length > 0}
                <VStack class="tg-date-presets w-min">
                  {#each presets as preset (preset.label)}
                    <Button
                      theme="ghost"
                      label={preset.label}
                      isDisabled={is_unavailable}
                      onclick={(event) => {
                        event.preventDefault();

                        if (is_unavailable) return;

                        value = new Date(preset.value);
                      }}
                    />
                  {/each}
                </VStack>
              {/if}

              <Calendar
                class="w-full"
                bind:value={getCalendarValue, setCalendarValue}
                bind:view
                {allowedViews}
                {min}
                {max}
                isFocused={true}
              />
            </HStack>
          </DropdownPopover>
        </DropdownWrapper>
      </div>
    {/if}
  </div>
</FieldErrorLine>

<style>
  /* The presets keep their column beside the days only where the popover holds the whole row:
     where it's cut narrower, as in a phone's window, they're left out and the days take its width,
     as in a date field with none. The calendar alone still reaches every date. */
  :global(.tg-date-presets-row) {
    container-type: inline-size;
  }
  /* Two classes, so it outweighs the column's own `flex` wherever Tailwind's sheet loads. */
  @container (width < 24rem) {
    :global(.tg-date-presets-row > .tg-date-presets) {
      display: none;
    }
  }

  input[type="date"]::-webkit-inner-spin-button,
  input[type="date"]::-webkit-outer-spin-button {
    -webkit-appearance: none;
    margin: 0;
  }

  input[type="date"]::-webkit-calendar-picker-indicator {
    display: none;
    -webkit-appearance: none;
  }

  input[type="date"] {
    -webkit-appearance: none;
    appearance: none;
  }
</style>
