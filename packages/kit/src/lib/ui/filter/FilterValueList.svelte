<script lang="ts">
  import { tick } from "svelte";
  import {
    Button,
    IconCheck,
    IconChevronLeft,
    KeyboardShortcut,
    Select,
    TabsActive,
    TabsButton,
    TabsWrapper,
    TextInput
  } from "../../index.js";
  import { isComposingKey } from "../../utils/composing.js";
  import { reserveFloatingThumbRoom } from "../../utils/scrollbar-room.js";
  import { getPopoverContext } from "../dropdown/context.svelte.js";
  import { createShortcutHint } from "../shortcuts/shortcut-hint.svelte.js";
  import type { FilterField, FilterOption, FilterValue } from "./filter-values.js";
  import {
    CHOICE_FILTER_OPERATORS,
    DATE_FILTER_RANGES,
    endOfDay,
    NUMBER_FILTER_OPERATORS,
    startOfDay,
    TEXT_FILTER_OPERATORS
  } from "./filter-values.js";
  import FilterCalendar from "./FilterCalendar.svelte";

  type Props = {
    field: FilterField;
    filter?: FilterValue | null;
    isKeyboardOpened?: boolean;
    onchange: (next: FilterValue | null) => void;
    ondone?: () => void;
    onnavigate?: (direction: -1 | 1) => void;
    onmodechange?: (mode: string) => void;
  };

  // One field's list. A choice list ticks several values and applies them, with its is / is not, on
  // Apply or Enter; a date, a yes-or-no or a one-value choice picks one and closes; a text or number
  // field applies on Apply or Enter. Closing without applying keeps what the filter had.
  let {
    field,
    filter = null,
    isKeyboardOpened = false,
    onchange,
    ondone = () => {},
    onnavigate = undefined,
    onmodechange = undefined
  }: Props = $props();

  const SEARCH_AFTER = 8;
  const TYPEAHEAD_RESET_MS = 600;
  // Up to three operators fit side by side; more go in a dropdown.
  const OPERATOR_TABS_MAX = 3;
  // Each side of is / is not has its key, shown beside it while the other is picked. = is + without
  // Shift.
  const SIDE_KEYS: Record<string, string> = { "-": "not_in", "+": "in", "=": "in" };
  const SIDE_KEY_HINTS: Record<string, string> = { not_in: "-", in: "+" };
  const uid = $props.id();
  const switch_hint = createShortcutHint();

  let root: HTMLDivElement | undefined = $state();
  let has_focus = $state(false);
  let search = $state("");
  // What is picked here waits until it is applied: the operator, the ticked values, the typed text.
  let draft_operator = $state("");
  let draft_values: string[] | null = $state(null);
  let draft_inputs: string[] | null = $state(null);
  // The first row starts highlighted, so Enter works as soon as the list opens.
  let active_index = $state(0);
  let typeahead = "";
  let typeahead_timer: ReturnType<typeof setTimeout> | undefined;
  // Space picks unless it is part of a search being typed ("in review" has one): typing hands it
  // to the search box, an arrow key hands it back to the list.
  let is_arrowing = false;
  // Where a Shift range starts: the last row toggled by a click, Space or Shift+Enter. Kept by value,
  // since a search changes which rows show and where.
  let anchor_value: string | null = $state(null);

  let operator = $derived.by(() => {
    const chosen = draft_operator || filter?.operator || field.operators[0] || "";

    return field.operators.includes(chosen) ? chosen : field.operators[0];
  });
  let values = $derived(filter?.values ?? []);
  let is_choice = $derived(field.type === "choice" && field.isMultiple === true);
  let is_single = $derived(
    field.type === "date" || field.type === "boolean" || (field.type === "choice" && !is_choice)
  );
  let picked = $derived(draft_values ?? values);
  let inputs = $derived(draft_inputs ?? values);
  let input_count = $derived(operator === "between" ? 2 : 1);
  let needed_inputs = $derived(
    Array.from({ length: input_count }, (_, index) => (inputs[index] ?? "").trim())
  );
  let can_apply = $derived(
    field.type !== "number" ||
      needed_inputs.every((value) => !value) ||
      needed_inputs.every((value) => value && Number.isFinite(Number(value)))
  );
  let number_operators = $derived(
    NUMBER_FILTER_OPERATORS.filter((candidate) => field.operators.includes(candidate.value))
  );
  let text_operators = $derived(
    TEXT_FILTER_OPERATORS.filter((candidate) => field.operators.includes(candidate.value))
  );
  let has_search = $derived(field.options.length > SEARCH_AFTER);
  // Every option's, not only the rows showing, so a search never moves the labels.
  let has_icons = $derived(field.options.some((option) => option.icon));
  // What the - / + hint shows and what its keys do, so one is never there without the other.
  let can_switch_side = $derived(is_choice && has_focus && !search);
  let visible_options = $derived(
    field.options.filter((option) => option.label.toLowerCase().includes(search.toLowerCase()))
  );
  // A date's own days come after its presets, as rows whose value starts with "@".
  let rows: FilterOption[] = $derived([
    ...visible_options,
    ...(field.type === "date"
      ? DATE_FILTER_RANGES.map((range) => ({ value: `@${range.value}`, label: range.label }))
      : [])
  ]);

  /** A date's range rows are picked by their operator; every other row by its value. */
  function isRowSelected(row: FilterOption) {
    return row.value.startsWith("@")
      ? filter?.operator === row.value.slice(1)
      : picked.includes(row.value);
  }

  // A date's Before…, After… and Between… rows open a calendar in place of the list.
  let date_mode = $state("");
  let date_heading = $derived.by(() => {
    const range = DATE_FILTER_RANGES.find((candidate) => candidate.value === date_mode);

    return `${field.label} ${range?.label.replace("…", "").toLowerCase() ?? ""}`;
  });

  $effect(() => {
    onmodechange?.(date_mode);
  });

  $effect(() => {
    if (active_index >= rows.length) active_index = Math.max(rows.length - 1, 0);
  });

  async function setOperator(next: string) {
    if (next === operator) return;

    draft_operator = next;
    // A range swaps its input boxes, so focus waits for the new ones.
    await tick();

    if (root) focusOnOpen(root);
  }

  function toggleValue(value: string) {
    draft_values = picked.includes(value)
      ? picked.filter((selected) => selected !== value)
      : [...picked, value];
  }

  function applyValues() {
    onchange(picked.length > 0 ? { operator, values: picked } : null);
    ondone();
  }

  // A one-value pick is a preset on a date (whatever range it held before) and equals elsewhere.
  function pickSingle(value: string) {
    const single_operator = field.type === "date" ? "preset" : "equals";
    const is_same = filter?.operator === single_operator && values[0] === value;

    onchange(is_same ? null : { operator: single_operator, values: [value] });
    ondone();
  }

  function setInput(index: number, raw: string) {
    const next = [...inputs];

    next[index] = raw;
    draft_inputs = next;
  }

  // Text applies what is typed; a number applies once every box it needs holds one.
  function applyInputs() {
    if (!can_apply) return;

    onchange(needed_inputs.every((value) => !value) ? null : { operator, values: needed_inputs });
    ondone();
  }

  // Before a day means before it starts, after a day once it ends, and a range covers both days.
  function pickDays(from: Date, to?: Date) {
    let days = [startOfDay(from).toISOString()];

    if (date_mode === "gt") days = [endOfDay(from).toISOString()];
    else if (date_mode === "between") {
      days = [startOfDay(from).toISOString(), endOfDay(to ?? from).toISOString()];
    }

    onchange({ operator: date_mode, values: days });
    ondone();
  }

  function activateRow(row: FilterOption) {
    if (row.value.startsWith("@")) date_mode = row.value.slice(1);
    else if (is_single) pickSingle(row.value);
    else {
      toggleValue(row.value);
      anchor_value = row.value;
    }
  }

  // Gives every showing row from the anchor to `index`, both ends included, the anchor's state, so a
  // range clears when its first row was cleared. Answers false when the anchor isn't showing, for the
  // caller to toggle the row alone and make it the anchor.
  function setRange(index: number) {
    const anchor_index = rows.findIndex((row) => row.value === anchor_value);

    if (!is_choice || anchor_value === null || anchor_index < 0) return false;

    const is_on = picked.includes(anchor_value);
    const range = rows
      .slice(Math.min(anchor_index, index), Math.max(anchor_index, index) + 1)
      .map((row) => row.value);

    draft_values = is_on
      ? [...picked, ...range.filter((value) => !picked.includes(value))]
      : picked.filter((value) => !range.includes(value));

    return true;
  }

  function clickRow(event: MouseEvent, row: FilterOption, index: number) {
    active_index = index;

    if (event.shiftKey && row.value !== anchor_value && setRange(index)) return;

    activateRow(row);
  }

  // Shift with an arrow stops at the ends rather than wrapping round, so a range never jumps across.
  // With no start showing, as when the list has just opened, a picked row under the highlight is the
  // start, so the range goes on from it and never takes it, or the next, out.
  function extendRange(step: -1 | 1) {
    const highlighted = rows[active_index];
    const has_anchor = rows.some((row) => row.value === anchor_value);
    const index = Math.min(Math.max(active_index + step, 0), rows.length - 1);

    if (!has_anchor && highlighted && picked.includes(highlighted.value)) {
      anchor_value = highlighted.value;
    }

    moveTo(index);

    if (!setRange(index) && rows[index]) activateRow(rows[index]);
  }

  // Enter completes the selection: the highlighted value joins it (never leaves it), and the list
  // applies and closes.
  function pickAndClose(row: FilterOption) {
    if (is_single) return activateRow(row);

    if (!picked.includes(row.value)) toggleValue(row.value);

    applyValues();
  }

  function moveTo(index: number) {
    if (rows.length === 0) return;

    active_index = (index + rows.length) % rows.length;
    document.getElementById(`${uid}-row-${active_index}`)?.scrollIntoView({ block: "nearest" });
  }

  /**
   * Esc while the search has words clears them and goes no further, from anywhere in the list (its
   * search, a tab, Clear or Apply) or the menu around it (the Filter menu's back button), as the
   * bar's own search does, so the list stays open; an empty search lets it on, and the list closes.
   * Answers whether it cleared.
   */
  export function escapeSearch(event: KeyboardEvent) {
    if (!search) return false;

    event.preventDefault();
    event.stopPropagation();
    search = "";
    active_index = 0;
    is_arrowing = false;
    anchor_value = null;

    return true;
  }

  function onkeydown(event: KeyboardEvent) {
    if (isComposingKey(event)) return;

    if (event.key === "Escape") {
      escapeSearch(event);
      return;
    }

    // Clear and Apply answer their own Enter and Space; every other key works as in the list.
    const is_footer_button =
      event.target instanceof HTMLElement && Boolean(event.target.closest("[data-filter-footer]"));

    if (is_footer_button && (event.key === "Enter" || event.key === " ")) return;

    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && event.shiftKey && is_choice) {
      event.preventDefault();
      is_arrowing = true;
      extendRange(event.key === "ArrowDown" ? 1 : -1);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      is_arrowing = true;
      moveTo(active_index + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      is_arrowing = true;
      moveTo(active_index - 1);
    } else if (event.key === "Enter") {
      const row = rows[active_index] ?? (search ? rows[0] : undefined);

      event.preventDefault();

      if (!row) applyValues();
      else if (event.shiftKey) activateRow(row);
      else pickAndClose(row);
    } else if (event.key === " " && (!search.trim() || is_arrowing)) {
      event.preventDefault();

      if (rows[active_index]) activateRow(rows[active_index]);
    } else if (
      can_switch_side &&
      event.key in SIDE_KEYS &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.altKey
    ) {
      event.preventDefault();
      setOperator(SIDE_KEYS[event.key]);
    } else if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && onnavigate && !search) {
      event.preventDefault();
      onnavigate(event.key === "ArrowLeft" ? -1 : 1);
    } else if (
      !(event.target instanceof HTMLInputElement) &&
      event.key.length === 1 &&
      !event.metaKey &&
      !event.ctrlKey
    ) {
      // Short lists have no search box, so typing jumps to the first value it starts. The key stops
      // here, so a page shortcut on the same letter does not fire.
      event.stopPropagation();
      clearTimeout(typeahead_timer);
      typeahead += event.key.toLowerCase();
      typeahead_timer = setTimeout(() => (typeahead = ""), TYPEAHEAD_RESET_MS);

      const index = rows.findIndex((row) => row.label.toLowerCase().startsWith(typeahead));

      if (index >= 0) moveTo(index);
    }
  }

  function onInputKeydown(event: KeyboardEvent & { currentTarget: HTMLInputElement }) {
    if (isComposingKey(event)) return;

    if (event.key === "Enter") {
      event.preventDefault();
      applyInputs();
    } else if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && onnavigate) {
      if (event.currentTarget.value) return;

      event.preventDefault();
      onnavigate(event.key === "ArrowLeft" ? -1 : 1);
    }
  }

  const popover = getPopoverContext();

  // The list takes focus each time it opens, so the keyboard works without a click. Reopened during
  // its closing fade, Svelte keeps the same element, so the popover opening is what counts.
  $effect(() => {
    const node = root;

    if (!node || (popover && !popover.isActive())) return;

    focusOnOpen(node);
  });

  function focusOnOpen(node: HTMLElement) {
    const target = node.querySelector("input") ?? node.querySelector("[role=listbox]");

    if (target instanceof HTMLElement) target.focus({ preventScroll: true });
  }
</script>

{#snippet operatorTabs(operators: FilterOption[], has_key_hint: boolean)}
  {@const is_key_visible = can_switch_side && (isKeyboardOpened || switch_hint.is_visible)}
  <div {@attach has_key_hint ? switch_hint.attach : undefined}>
    <TabsWrapper
      ariaLabel="Condition"
      size="medium"
      bind:activeId={
        () => `${uid}-${operator}`, (tab_id: string) => setOperator(tab_id.slice(uid.length + 1))
      }
    >
      <TabsActive />
      {#each operators as option (option.value)}
        <TabsButton
          id={`${uid}-${option.value}`}
          useIdAsLabel={false}
          tabindex={-1}
          class="js-tg-nohide-dropdown text-xs font-semibold"
        >
          <span class="relative">
            {option.label}
            {#if has_key_hint && option.value !== operator}
              <!-- The key sits on the side it would switch to, hanging off the label so the label
              stays centred. -->
              <span
                class={[
                  "pointer-events-none absolute top-1/2 left-full ml-1.5 -translate-y-1/2 transition-opacity duration-[var(--motion-duration-quick)]",
                  is_key_visible ? "opacity-100" : "opacity-0"
                ]}
              >
                <KeyboardShortcut label={SIDE_KEY_HINTS[option.value]} size="small" />
              </span>
            {/if}
          </span>
        </TabsButton>
      {/each}
    </TabsWrapper>
  </div>
{/snippet}

{#snippet operatorSelect(operators: FilterOption[], classes: string)}
  <Select
    class={classes}
    options={operators}
    bind:value={() => operator, (next) => setOperator(String(next))}
  />
{/snippet}

{#snippet numberBox(index: number, placeholder: string)}
  <TextInput
    inputmode="decimal"
    {placeholder}
    value={inputs[index] ?? ""}
    oninput={(event: Event & { currentTarget: HTMLInputElement }) =>
      setInput(index, event.currentTarget.value)}
    onkeydown={onInputKeydown}
  />
{/snippet}

<!-- A row without an icon keeps its room in a list that has them, so the labels line up. -->
{#snippet icon(row: FilterOption)}
  {#if has_icons}
    <span data-filter-icon class="flex h-5 w-4 shrink-0 items-center justify-center text-gray-900">
      {#if row.icon}<row.icon class="h-4 w-4" />{/if}
    </span>
  {/if}
{/snippet}

<!-- A caption keeps its whole width and the label gives way to it; tabular figures line counts up
     down the column. -->
{#snippet caption(row: FilterOption)}
  {#if row.caption}
    <span
      class="shrink-0 text-right text-xs font-normal text-gray-800 tabular-nums"
      data-filter-caption
    >
      {row.caption}
    </span>
  {/if}
{/snippet}

{#snippet applyFooter()}
  <div class="flex justify-end border-t border-gray-alpha-400 pt-2">
    <Button label="Apply" isDisabled={!can_apply} onclick={applyInputs} />
  </div>
{/snippet}

{#if field.type === "text"}
  <div class="flex w-72 flex-col gap-2 p-1" bind:this={root}>
    {#if text_operators.length > OPERATOR_TABS_MAX}
      {@render operatorSelect(text_operators, "w-full")}
    {:else if text_operators.length > 1}
      {@render operatorTabs(text_operators, false)}
    {/if}
    <TextInput
      placeholder={field.label}
      value={inputs[0] ?? ""}
      oninput={(event: Event & { currentTarget: HTMLInputElement }) =>
        setInput(0, event.currentTarget.value)}
      onkeydown={onInputKeydown}
    />
    {@render applyFooter()}
  </div>
{:else if field.type === "number"}
  <div class="flex w-80 flex-col gap-2 p-1" bind:this={root}>
    <!-- The comparison sits beside the number; a range puts its two boxes under it. -->
    <div class="flex items-start gap-2">
      {#if number_operators.length > 1}
        {@render operatorSelect(
          number_operators,
          operator === "between" ? "w-full" : "w-36 shrink-0"
        )}
      {/if}
      {#if operator !== "between"}
        <div class="min-w-0 flex-1">{@render numberBox(0, field.label)}</div>
      {/if}
    </div>
    {#if operator === "between"}
      <div class="flex items-center gap-2">
        {@render numberBox(0, "From")}
        <span class="text-sm text-gray-900">to</span>
        {@render numberBox(1, "To")}
      </div>
    {/if}
    {@render applyFooter()}
  </div>
{:else if field.type === "date" && date_mode}
  <div class="flex flex-col gap-2 p-1" bind:this={root}>
    <button
      type="button"
      class="js-tg-nohide-dropdown tg-touch-row flex h-8 items-center gap-1 rounded-md px-1.5 text-left text-sm font-semibold text-gray-1000 hover:bg-hover focus:outline-hidden focus-visible:ring-focus focus-visible:ring-primary"
      onclick={() => (date_mode = "")}
    >
      <IconChevronLeft class="h-4 w-4 text-gray-900" />
      {date_heading}
    </button>
    <!-- Picking applies and closes: one day, or the last day of a range. -->
    <FilterCalendar
      mode={date_mode === "between" ? "range" : "single"}
      from={filter?.operator === date_mode ? new Date(values[0]) : undefined}
      to={filter?.operator === "between" && date_mode === "between"
        ? new Date(values[1])
        : undefined}
      onpick={pickDays}
    />
  </div>
{:else}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <!-- min-h-0 down to the list lets the list give up height first, so a short popover scrolls the
       rows and keeps the operator tabs, Clear and Apply in view. -->
  <div
    class="flex min-h-0 w-60 flex-col gap-1"
    bind:this={root}
    {onkeydown}
    onfocusin={() => (has_focus = true)}
    onfocusout={(event) => {
      const next = event.relatedTarget;

      has_focus = next instanceof Node && Boolean(root?.contains(next));
    }}
  >
    {#if is_choice}
      <div class="px-1 pt-0.5 pb-1">
        {@render operatorTabs(CHOICE_FILTER_OPERATORS, true)}
      </div>
    {/if}

    {#if has_search}
      <div class="px-1 pb-1">
        <TextInput
          placeholder={`Search ${field.label.toLowerCase()}`}
          bind:value={search}
          aria-controls={`${uid}-list`}
          aria-activedescendant={`${uid}-row-${active_index}`}
          oninput={() => {
            active_index = 0;
            is_arrowing = false;

            if (!search) anchor_value = null;
          }}
        />
      </div>
    {/if}

    <div
      id={`${uid}-list`}
      role="listbox"
      aria-label={field.label}
      aria-multiselectable={!is_single}
      aria-activedescendant={has_search ? undefined : `${uid}-row-${active_index}`}
      tabindex={has_search ? -1 : 0}
      class="tg-touch-list flex max-h-80 min-h-0 flex-col gap-1 overflow-y-auto focus:outline-hidden"
      {@attach reserveFloatingThumbRoom}
    >
      {#each rows as row, index (row.value)}
        {@const is_selected = isRowSelected(row)}
        {#if row.value === "@lt"}
          <hr class="my-1 border-gray-alpha-400" />
        {/if}
        <button
          type="button"
          id={`${uid}-row-${index}`}
          role="option"
          aria-selected={is_selected}
          tabindex={-1}
          class={[
            "js-tg-nohide-dropdown tg-touch-row flex h-8 w-full shrink-0 items-center gap-2.5 rounded-md px-2 text-left text-sm text-gray-1000 transition-colors duration-[var(--motion-duration-base)] ease-[var(--motion-ease-out)] focus:outline-hidden",
            is_single ? "font-normal" : "font-medium",
            is_single && is_selected && "bg-gray-alpha-300",
            !(is_single && is_selected) && index === active_index && "bg-hover"
          ]}
          onpointermove={() => (active_index = index)}
          onmousedown={(event) => {
            // The browser's own shift-click would select the rows' text.
            if (event.shiftKey && is_choice) event.preventDefault();
          }}
          onclick={(event) => clickRow(event, row, index)}
        >
          {#if is_single}
            <!-- A one-value list highlights its pick, as a MenuItem's, so captions keep the edge. -->
            {@render icon(row)}
            <span class="min-w-0 flex-1 truncate">{row.label}</span>
            {@render caption(row)}
          {:else}
            <span
              class={[
                "flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border shadow-xs transition-colors duration-[var(--motion-duration-quick)]",
                is_selected ? "border-primary bg-primary" : "border-gray-500 bg-background-100",
                !is_selected && index === active_index && "border-gray-700"
              ]}
            >
              {#if is_selected}
                <IconCheck class="h-3 w-3 stroke-[3] text-white" />
              {/if}
            </span>
            {@render icon(row)}
            <span class="min-w-0 flex-1 truncate">{row.label}</span>
            {@render caption(row)}
          {/if}
        </button>
      {:else}
        <p class="px-2 py-1.5 text-sm text-gray-900">Nothing matches</p>
      {/each}
    </div>

    {#if is_choice}
      <!-- Picks wait for Apply, so ticking several with the mouse never closes the list. -->
      <div
        data-filter-footer
        class="tg-touch-clear mt-1 flex items-center justify-between gap-2 border-t border-gray-alpha-400 px-1 pt-2"
      >
        <Button
          theme="outline"
          label="Clear"
          class="js-tg-nohide-dropdown"
          isDisabled={picked.length === 0}
          onclick={() => (draft_values = [])}
        />
        <Button label="Apply" onclick={applyValues} />
      </div>
    {/if}
  </div>
{/if}
