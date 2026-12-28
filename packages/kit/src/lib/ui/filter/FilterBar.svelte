<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import type { Snippet } from "svelte";
  import { tick, untrack } from "svelte";
  import { on } from "svelte/events";
  import {
    app,
    Button,
    DropdownPopover,
    DropdownWrapper,
    hideDropdown,
    IconChevronDown,
    IconChevronLeft,
    IconChevronRight,
    IconClose,
    IconFilter,
    IconSearch,
    KeyboardShortcut,
    motionFade,
    Shortcut,
    showDropdown,
    Spinner,
    TextInput,
    Tooltip
  } from "../../index.js";
  import { isComposingKey } from "../../utils/composing.js";
  import { merge } from "../../utils/css.js";
  import { copyQueryUrl } from "../../utils/form.svelte.js";
  import { createFilterFields, listChipKeys } from "./filter-fields.svelte.js";
  import type { FilterField, FilterValue } from "./filter-values.js";
  import {
    describeFilterValue,
    findFilterOptionLabel,
    formatFilterValue,
    listFilterWordings,
    readFilterQuery,
    readFilterValue,
    writeFilterQuery
  } from "./filter-values.js";
  import FilterValueList from "./FilterValueList.svelte";
  import { createWordingFit } from "./wording-fit.svelte.js";

  type Props = {
    /** Fields always shown as chips. Default is every field */
    pinned?: string[];
    /** Each field's query value, as the API reads it: `{ status: "in:active,blocked" }` */
    filters?: Record<string, string>;
    search?: string;
    /** Default is `false` */
    hasSearch?: boolean;
    /** The query parameter the search writes. Default is `"q"` */
    searchKey?: string;
    /** Default is `"Search"` */
    searchPlaceholder?: string;
    /** Keeps the values in the address. Default is `true` */
    url?: boolean;
    /** The load a change reruns in URL mode. Default is `"page:load"` */
    depends?: `${string}:${string}`;
    /**
     * Enter in the search hands its words to this, which writes the filters it reads into them.
     * Resolve false when the read was dropped (the person clicked a chip or a link mid-read): the
     * box keeps its words as they are.
     */
    onask?: (text: string) => Promise<void | boolean> | void | boolean;
    /**
     * Where the chips go: `"beside"` the search at its own width, or `"below"` it in a row of their
     * own, the search taking the bar's width. Default is `"below"` for an AI's box (`onask`) with
     * nothing pinned, and `"beside"` otherwise
     */
    chipPlacement?: "beside" | "below";
    /** Default is `"medium"` */
    size?: "small" | "medium" | "large";
    /** Default is `true` */
    hasShortcuts?: boolean;
    class?: string;
    children: Snippet;
  };

  // One bar whose fields are its children (FilterChoice, FilterText, FilterNumber, FilterBoolean,
  // FilterDate). Pinned fields always show as chips and any field with a value joins them; the
  // Filter button appears once some field is not pinned and lists the fields not on the bar yet.
  let {
    pinned = undefined,
    filters = $bindable({}),
    search = $bindable(""),
    hasSearch = false,
    searchKey = "q",
    searchPlaceholder = "Search",
    url = true,
    depends = "page:load",
    onask = undefined,
    chipPlacement = undefined,
    size = "medium",
    hasShortcuts = true,
    class: classes = "",
    children
  }: Props = $props();

  const registry = createFilterFields();
  const wording_fit = createWordingFit();
  const uid = $props.id();
  const menu_id = `${uid}-menu`;
  const STAGGER_MS = 70;
  const FLASH_MS = 1200;
  const LOCAL_CHANGE_MS = 600;
  const MENU_VALUE_LIMIT = 6;
  // Control heights follow Kit's small, medium and large (Button, TextInput, Tabs). The search's end
  // slot (the / hint, the clear button, the spinner) is a square, 16px in a small box and 20px
  // otherwise, inset by half of what the height leaves around it, so it sits as far from the right
  // edge as from the top and bottom.
  const SIZE_STYLES = {
    small: {
      chip: "h-6 text-xs rounded-md",
      chip_left: "pl-2",
      chip_unset_right: "pr-1.5",
      chip_set_right: "pr-1",
      close: "pl-0.5 pr-1.5 rounded-r-md",
      icon: "h-3 w-3",
      search: "h-6 py-0 pl-7 pr-7 text-xs sm:text-xs",
      search_icon: "left-2 h-3.5 w-3.5",
      search_end: "right-1 h-4 w-4",
      search_end_icon: "h-3 w-3",
      search_width: "sm:w-56",
      gap: "gap-1.5",
      button_class: "px-2 text-xs"
    },
    medium: {
      chip: "h-9 text-sm rounded-md",
      chip_left: "pl-3",
      chip_unset_right: "pr-2.5",
      chip_set_right: "pr-1.5",
      close: "pl-0.5 pr-2.5 rounded-r-md",
      icon: "h-4 w-4",
      search: "h-9 pl-9 pr-9",
      search_icon: "left-3 h-4 w-4",
      search_end: "right-2 h-5 w-5",
      search_end_icon: "h-3.5 w-3.5",
      search_width: "sm:w-72",
      gap: "gap-2",
      button_class: ""
    },
    large: {
      chip: "h-12 text-base rounded-lg",
      chip_left: "pl-4",
      chip_unset_right: "pr-3.5",
      chip_set_right: "pr-2",
      close: "pl-1 pr-3.5 rounded-r-lg",
      icon: "h-4 w-4",
      search: "h-12 pl-11 pr-11 text-base sm:text-base",
      search_icon: "left-4 h-5 w-5",
      search_end: "right-3.5 h-5 w-5",
      search_end_icon: "h-3.5 w-3.5",
      search_width: "sm:w-80",
      gap: "gap-3",
      button_class: "px-4 text-base"
    }
  };

  let fields = $derived(registry.fields);
  let size_style = $derived(SIZE_STYLES[size]);
  let has_search_box = $derived(hasSearch || Boolean(onask));
  let values_by_key = $derived.by(() => {
    const values: Record<string, FilterValue | null> = {};

    for (const field of fields) values[field.key] = readFilterValue(field, filters[field.key]);

    return values;
  });

  // In URL mode the bar's values are the address's: it reads them on every navigation and writes
  // each change back, so a link, Back or an AI writing the address all land as chips.
  $effect(() => {
    if (!url) return;

    filters = readFilterQuery(new URLSearchParams(page.url.search), fields);

    if (has_search_box) search = page.url.searchParams.get(searchKey) ?? "";
  });

  function writeUrl(next_filters: Record<string, string>, next_search: string) {
    const query = writeFilterQuery({
      params: copyQueryUrl().searchParams,
      fields,
      filters: next_filters,
      search_key: has_search_box ? searchKey : "",
      search: next_search
    });

    return goto(query, {
      replace: true,
      reset: false,
      invalidate: [depends]
    });
  }

  // The bar holds a change at once, before the address catches up, so a second change made while
  // the first navigates builds on it instead of on the address it left.
  function commitFilters(next: Record<string, string>) {
    filters = next;

    if (url) writeUrl(next, search);
  }

  // The search is held trimmed, as the address holds it, so the address catching up never rewrites
  // the box while a word is being typed.
  function commitSearch(next: string) {
    search = next.trim();

    if (url) writeUrl(filters, search);
  }

  // Chips there before the first frame land in place; only later arrivals fade in and glow.
  let is_ready = $state(false);

  $effect(() => {
    const frame = requestAnimationFrame(() => (is_ready = true));

    return () => cancelAnimationFrame(frame);
  });

  const chipId = (key: string) => `${uid}-chip-${key}`;

  let pinned_keys = $derived(pinned ?? fields.map((field) => field.key));
  let has_menu = $derived(fields.some((field) => !pinned_keys.includes(field.key)));
  // An AI's box takes sentences, so with nothing pinned it takes the bar's width and the chips its
  // words turn into go to a row under it, unless the page keeps them beside it (a dense header). A
  // plain search keeps its width and its chips beside it, pinned or not.
  let is_search_first = $derived(
    has_search_box &&
      (chipPlacement ? chipPlacement === "below" : Boolean(onask) && pinned_keys.length === 0)
  );
  let open_dropdown_id = $derived(app.dropdownId ?? "");
  // The last input, read as a list opens: a list opened from the keyboard shows its key hints at
  // once, one opened with the pointer only once the pointer rests on them.
  let is_last_input_keyboard = false;
  let is_keyboard_open = $derived(Boolean(open_dropdown_id) && is_last_input_keyboard);

  $effect(() => {
    const removers = [
      on(window, "keydown", () => (is_last_input_keyboard = true), { capture: true }),
      on(window, "pointerdown", () => (is_last_input_keyboard = false), { capture: true })
    ];

    return () => {
      for (const remove of removers) remove();
    };
  });

  let open_chip_key = $derived(
    open_dropdown_id.startsWith(`${uid}-chip-`) ? open_dropdown_id.slice(`${uid}-chip-`.length) : ""
  );
  // The list keeps its identity while the same chips show, so an open list never loses its anchor.
  // Chips that arrive together (an AI writing three filters) fade in one after another; each new
  // chip's delay is set here, where every change to the chips passes, and read as it mounts.
  let last_chip_keys: string[] = [];
  const arrival_delays: Record<string, number> = {};
  let chip_keys = $derived.by(() => {
    const keys = listChipKeys({ fields, pinned_keys, filters, open_key: open_chip_key });

    if (keys.join() === last_chip_keys.join()) return last_chip_keys;

    const arrivals = keys.filter((key) => !last_chip_keys.includes(key));

    for (const key of Object.keys(arrival_delays)) delete arrival_delays[key];
    for (const [index, key] of arrivals.entries()) arrival_delays[key] = index * STAGGER_MS;
    last_chip_keys = keys;

    return keys;
  });

  // A value that changes from outside the bar (the URL, an AI) glows once so the eye finds it.
  let flash_keys: string[] = $state([]);
  const local_keys = new Set<string>();
  let previous_values: Record<string, string> = {};

  $effect(() => {
    const current = { ...filters };
    const changed = Object.keys(current).filter(
      (key) => current[key] && current[key] !== previous_values[key] && !local_keys.has(key)
    );

    previous_values = current;

    // What the page loaded with is no change.
    if (!untrack(() => is_ready) || changed.length === 0) return;

    untrack(() => {
      flash_keys = [...new Set([...flash_keys, ...changed])];
    });

    setTimeout(
      () => {
        flash_keys = flash_keys.filter((key) => !changed.includes(key));
      },
      FLASH_MS + changed.length * STAGGER_MS
    );
  });

  function findBarField(key: string): FilterField {
    const field = fields.find((candidate) => candidate.key === key);

    if (!field) throw new Error(`No filter field ${key}`);

    return field;
  }

  function setValue(key: string, next: FilterValue | null) {
    const field = findBarField(key);
    const updated = { ...filters };

    if (next && next.values.length > 0) updated[key] = formatFilterValue(field, next);
    else delete updated[key];

    local_keys.add(key);
    setTimeout(() => local_keys.delete(key), LOCAL_CHANGE_MS);
    commitFilters(updated);
  }

  let is_menu_open = $derived(open_dropdown_id === menu_id);
  // The menu offers only the fields not on the bar yet: a pinned field or one with a chip is there
  // already, and comes back once its chip goes. With none left the button is disabled, though an
  // open menu stays until it closes, so a list being picked in keeps its place.
  let menu_fields = $derived(fields.filter((field) => !chip_keys.includes(field.key)));
  let is_menu_full = $derived(has_menu && menu_fields.length === 0 && !is_menu_open);
  let is_menu_available = $derived(has_menu && !is_menu_full);

  // The bar's keyboard stops, left to right: every chip, then the Filter button while it can add one.
  let stop_ids = $derived([...chip_keys.map(chipId), ...(is_menu_available ? [menu_id] : [])]);

  function findStop(id: string) {
    const element = document.querySelector(`[data-filter-stop="${id}"]`);

    return element instanceof HTMLElement ? element : undefined;
  }

  function focusStop(id: string) {
    findStop(id)?.focus();
  }

  function focusSearch() {
    document.getElementById(`${uid}-search`)?.focus();
  }

  function neighbourOf(id: string, direction: -1 | 1) {
    const index = stop_ids.indexOf(id);

    return stop_ids[(index + direction + stop_ids.length) % stop_ids.length];
  }

  // From an open list, ← and → open the neighbouring chip's list, like a menu bar.
  function openNeighbour(id: string, direction: -1 | 1) {
    const next = neighbourOf(id, direction);

    hideDropdown(id);
    showDropdown(next);
    focusStop(next);
  }

  // Backspace on a set chip clears it; a chip that leaves the bar hands focus to the Filter button.
  // Focus that would be lost goes to the Filter button, else the first chip, else the search.
  function focusFallback() {
    const target = is_menu_available ? menu_id : stop_ids[0];

    if (target) focusStop(target);
    else focusSearch();
  }

  async function clearChip(key: string) {
    setValue(key, null);
    await tick();

    if (!findStop(chipId(key))) focusFallback();
  }

  function onStopKeydown(event: KeyboardEvent, id: string, key?: string) {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      focusStop(neighbourOf(id, event.key === "ArrowLeft" ? -1 : 1));
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      showDropdown(id);
    } else if ((event.key === "Backspace" || event.key === "Delete") && key && filters[key]) {
      event.preventDefault();
      clearChip(key);
    }
  }

  // Focus goes back to the chip whose list closed, so Escape leaves the keyboard where it was.
  let previous_dropdown_id = "";

  $effect(() => {
    const current = open_dropdown_id;
    const closed = previous_dropdown_id;

    previous_dropdown_id = current;

    if (current || !closed.startsWith(`${uid}-`)) return;

    // The closing list fades out with focus still inside it, so "inside the chip" counts as lost. A
    // chip its list just cleared out of the bar hands focus on.
    queueMicrotask(() => {
      const focused = document.activeElement;
      const stop = findStop(closed);
      const wrapper = stop?.closest(".tg-dropdown-wrapper");
      const is_lost = !focused || focused === document.body || !focused.isConnected;

      if (stop && (is_lost || wrapper?.contains(focused))) focusStop(closed);
      else if (!stop && is_lost) focusFallback();
    });
  });

  function openBar() {
    const target = is_menu_available ? menu_id : stop_ids[0];

    if (!target) return;

    showDropdown(target);
    focusStop(target);
  }

  // The Filter menu: type to find a field or a value, Enter to pick.
  type MenuRow = {
    id: string;
    field: FilterField;
    value: string;
    icon?: FilterField["options"][number]["icon"];
  };

  let menu_field_key = $state("");
  let menu_list_mode = $state("");
  // The field's list the menu shows, for its back button's Esc.
  let menu_value_list: { escapeSearch: (event: KeyboardEvent) => boolean } | undefined = $state();
  let menu_search = $state("");
  let menu_active = $state(0);
  // As in a list: Space picks unless it is part of a search being typed.
  let is_menu_arrowing = false;
  let menu_field = $derived(fields.find((field) => field.key === menu_field_key));
  let menu_rows = $derived.by(() => {
    const text = menu_search.trim().toLowerCase();
    const rows: MenuRow[] = menu_fields
      .filter((field) => field.label.toLowerCase().includes(text))
      .map((field) => ({ id: field.key, field, value: "" }));

    if (text.length < 2) return rows;

    const value_rows = menu_fields.flatMap((field) =>
      field.options
        .filter((option) => option.label.toLowerCase().includes(text))
        .map((option) => ({
          id: `${field.key}:${option.value}`,
          field,
          value: option.value,
          icon: option.icon
        }))
    );

    return [...rows, ...value_rows.slice(0, MENU_VALUE_LIMIT)];
  });
  // A value without an icon keeps its room beside those that have one, so the labels line up.
  let has_menu_icons = $derived(menu_rows.some((row) => row.icon));

  // The menu opens on its field list. It resets as it opens, not as it closes, so a closing menu
  // fades out showing what was picked.
  $effect(() => {
    if (!is_menu_open) return;

    menu_field_key = "";
    menu_list_mode = "";
    menu_search = "";
    menu_active = 0;
    is_menu_arrowing = false;
  });

  function pickMenuRow(row: MenuRow) {
    if (!row.value) {
      menu_field_key = row.field.key;
      return;
    }

    const current = values_by_key[row.field.key];
    let next: FilterValue = { operator: "equals", values: [row.value] };

    if (row.field.type === "date") next = { operator: "preset", values: [row.value] };
    else if (row.field.type === "choice" && row.field.isMultiple && current) {
      const values = current.values.includes(row.value)
        ? current.values
        : [...current.values, row.value];

      next = { operator: current.operator, values };
    } else if (row.field.type === "choice" && row.field.isMultiple) {
      next = { operator: "in", values: [row.value] };
    }

    setValue(row.field.key, next);
    hideDropdown(menu_id);
  }

  function onMenuKeydown(event: KeyboardEvent) {
    if (isComposingKey(event)) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      is_menu_arrowing = true;
      menu_active = (menu_active + 1) % menu_rows.length;
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      is_menu_arrowing = true;
      menu_active = (menu_active - 1 + menu_rows.length) % menu_rows.length;
    } else if (event.key === "Enter" && menu_rows[menu_active]) {
      event.preventDefault();
      pickMenuRow(menu_rows[menu_active]);
    } else if (event.key === " " && (!menu_search.trim() || is_menu_arrowing)) {
      event.preventDefault();

      if (menu_rows[menu_active]) pickMenuRow(menu_rows[menu_active]);
    } else if (event.key === "ArrowLeft" && !menu_search) {
      event.preventDefault();
      openNeighbour(menu_id, -1);
    } else if (event.key === "Escape" && menu_search) {
      // While the search has words, Esc clears them and goes no further, as the bar's own search
      // does, so the menu stays open; an empty search lets it on, and the menu closes.
      event.preventDefault();
      event.stopPropagation();
      menu_search = "";
      menu_active = 0;
      is_menu_arrowing = false;
    }
  }

  // The search is live, or with `onask` Enter hands the words to the product's AI instead. The box
  // shows the search until typing (or a request not yet sent) overrides it.
  let search_draft = $derived(search);
  let is_asking = $state(false);

  async function onSearchKeydown(event: KeyboardEvent & { currentTarget: HTMLInputElement }) {
    if (isComposingKey(event)) return;

    if (event.key === "Escape") {
      if (search_draft) {
        // While the box has text, Esc clears it and goes no further, so nothing open around the
        // bar closes with it; an empty box lets it on.
        event.preventDefault();
        event.stopPropagation();
        search_draft = "";
        commitSearch("");
      } else {
        event.currentTarget.blur();
      }
    } else if (event.key === "Enter" && onask && search_draft.trim()) {
      event.preventDefault();
      is_asking = true;

      const asked = search_draft;

      try {
        const answer = await onask(asked);

        // The request turned into chips; the box keeps only the words the AI left as a search,
        // unless the person typed on while it read, or the read was dropped and left nothing to
        // show in their place.
        if (answer !== false && search_draft === asked) search_draft = search;
      } finally {
        is_asking = false;
      }
    }
  }
</script>

<!-- The children draw nothing: each declares one field. -->
{@render children()}

{#if hasShortcuts}
  {#if has_search_box}
    <Shortcut keys="/" description="Search" group="Filters" action={focusSearch} />
  {/if}
  {#if !has_menu}
    <Shortcut keys="f" description="Filter" group="Filters" action={openBar} />
  {/if}
{/if}

{#snippet searchBox()}
  <div
    class={[
      "group relative",
      is_search_first ? "min-w-0 flex-1" : ["w-full", size_style.search_width]
    ]}
  >
    <TextInput
      id={`${uid}-search`}
      placeholder={searchPlaceholder}
      enterkeyhint="search"
      class={size_style.search}
      value={search_draft}
      oninput={(event: Event & { currentTarget: HTMLInputElement }) => {
        search_draft = event.currentTarget.value;

        // An emptied box is no search, with an AI or without.
        if (!onask || !search_draft.trim()) commitSearch(search_draft);
      }}
      onkeydown={onSearchKeydown}
    />
    <IconSearch
      class={merge(
        "pointer-events-none absolute top-1/2 -translate-y-1/2 text-gray-800",
        size_style.search_icon
      )}
    />
    <!-- Clicks pass through to the box, so a click on the / hint focuses it as pressing / does; only
         the clear button takes its own. -->
    <span
      class={merge(
        "pointer-events-none absolute top-1/2 flex -translate-y-1/2 items-center justify-center",
        size_style.search_end
      )}
    >
      {#if is_asking}
        <Spinner class="h-4 w-4" />
      {:else if search_draft}
        <button
          type="button"
          tabindex={-1}
          aria-label="Clear the search"
          class="pointer-events-auto flex h-full w-full items-center justify-center rounded-sm text-gray-900 hover:text-gray-1000"
          onclick={() => {
            search_draft = "";
            commitSearch("");
            focusSearch();
          }}
        >
          <IconClose class={size_style.search_end_icon} />
        </button>
      {:else if hasShortcuts}
        <!-- Pressing / inside the box types a slash, so the hint only shows while it can work. -->
        <KeyboardShortcut
          keys="/"
          size={size === "small" ? "xsmall" : "small"}
          class="group-focus-within:hidden"
        />
      {/if}
    </span>
  </div>
{/snippet}

{#snippet filterButton()}
  <Button
    theme="outline"
    label="Filter"
    icon={IconFilter}
    shortcut={hasShortcuts ? "f" : undefined}
    shortcutDescription="Filter"
    shortcutGroup="Filters"
    {size}
    isDisabled={is_menu_full}
    class={size_style.button_class}
    data-filter-stop={menu_id}
    aria-haspopup="dialog"
    onkeydown={(event: KeyboardEvent) => onStopKeydown(event, menu_id)}
    onclick={() => (is_menu_open ? hideDropdown(menu_id) : openBar())}
  />
{/snippet}

{#snippet filterMenu()}
  <DropdownWrapper id={menu_id}>
    {#if is_menu_full}
      <Tooltip label="Every filter is in use">{@render filterButton()}</Tooltip>
    {:else}
      {@render filterButton()}
    {/if}
    <DropdownPopover role="dialog" aria-label="Filter by" verticalAlign="bottom">
      {#if menu_field}
        <div class="flex min-h-0 flex-col gap-1">
          <!-- A list showing a calendar heads itself ("Created before"), so the menu's own heading
          steps aside rather than stacking a second back button over it. -->
          {#if !menu_list_mode}
            <!-- Esc here clears the list's search first, as Esc in the list does. -->
            <button
              type="button"
              class="js-tg-nohide-dropdown tg-touch-row flex h-8 items-center gap-1 rounded-md px-1.5 text-left text-sm font-semibold text-gray-1000 hover:bg-hover focus:outline-hidden focus-visible:ring-focus focus-visible:ring-primary"
              onclick={() => (menu_field_key = "")}
              onkeydown={(event) => {
                if (event.key === "Escape") menu_value_list?.escapeSearch(event);
              }}
            >
              <IconChevronLeft class="h-4 w-4 text-gray-900" />
              {menu_field.label}
            </button>
            <hr class="mb-1 border-gray-alpha-400" />
          {/if}
          <FilterValueList
            bind:this={menu_value_list}
            field={menu_field}
            filter={values_by_key[menu_field.key]}
            isKeyboardOpened={is_keyboard_open}
            onchange={(next) => setValue(menu_field_key, next)}
            ondone={() => hideDropdown(menu_id)}
            onnavigate={(direction) => {
              if (direction === -1) menu_field_key = "";
            }}
            onmodechange={(mode) => (menu_list_mode = mode)}
          />
        </div>
      {:else}
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div class="flex w-64 flex-col gap-1" onkeydown={onMenuKeydown}>
          <div class="px-1 pb-1">
            <TextInput
              placeholder="Filter by"
              isFocused={true}
              bind:value={menu_search}
              oninput={() => {
                menu_active = 0;
                is_menu_arrowing = false;
              }}
            />
          </div>
          {#each menu_rows as row, index (row.id)}
            {@const current = values_by_key[row.field.key]}
            {#if row.value && !menu_rows[index - 1]?.value}
              <p class="px-2 pt-2 pb-0.5 text-xs font-medium text-gray-800">Values</p>
            {/if}
            <button
              type="button"
              tabindex={-1}
              class={[
                "js-tg-nohide-dropdown tg-touch-row flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-sm font-medium text-gray-1000 focus:outline-hidden",
                index === menu_active && "bg-hover"
              ]}
              onpointermove={() => (menu_active = index)}
              onclick={() => pickMenuRow(row)}
            >
              {#if row.value}
                {#if has_menu_icons}
                  <span
                    data-filter-icon
                    class="flex h-5 w-4 shrink-0 items-center justify-center text-gray-900"
                  >
                    {#if row.icon}<row.icon class="h-4 w-4" />{/if}
                  </span>
                {/if}
                <span class="min-w-0 flex-1 truncate">
                  {findFilterOptionLabel(row.field, row.value)}
                </span>
                <span class="text-xs text-gray-800">{row.field.label}</span>
              {:else}
                <span class="flex-1">{row.field.label}</span>
                {#if filters[row.field.key]}
                  <span class="max-w-28 truncate text-xs text-gray-800">
                    {current ? describeFilterValue(row.field, current) : filters[row.field.key]}
                  </span>
                {/if}
                <IconChevronRight class="h-4 w-4 text-gray-800" />
              {/if}
            </button>
          {:else}
            <p class="px-2 py-1.5 text-sm text-gray-900">Nothing matches</p>
          {/each}
        </div>
      {/if}
    </DropdownPopover>
  </DropdownWrapper>
{/snippet}

{#snippet chips()}
  {#each chip_keys as key (key)}
    {@const field = findBarField(key)}
    {@const value = values_by_key[key]}
    {@const raw = filters[key]}
    {@const chip_id = chipId(key)}
    <div
      class={["tg-touch-pass", size === "large" ? "rounded-lg" : "rounded-md"]}
      in:motionFade={{
        delay: is_ready ? (arrival_delays[key] ?? 0) : 0,
        duration: is_ready ? "quick" : "instant"
      }}
    >
      <DropdownWrapper id={chip_id}>
        <!-- A chip set from outside the bar (the URL, an AI) glows once as it arrives. -->
        <div
          data-tg-filter-arrival={flash_keys.includes(key) ? "" : undefined}
          style:--filter-arrival-delay={`${(arrival_delays[key] ?? 0) + 120}ms`}
          class={[
            "tg-touch-tight flex items-stretch shadow-xs ring-1 transition-colors ring-inset",
            "has-focus-visible:ring-focus has-focus-visible:ring-primary",
            size_style.chip,
            raw
              ? "bg-gray-alpha-200 !shadow-none ring-transparent"
              : "bg-background-100 ring-gray-400"
          ]}
        >
          <!-- The focus ring belongs to the whole chip, its clear button included. -->
          <button
            type="button"
            data-filter-stop={chip_id}
            class={[
              "tg-touch-target flex items-center gap-1.5 whitespace-nowrap focus:outline-hidden",
              size === "large" ? "rounded-lg" : "rounded-md",
              size_style.chip_left,
              raw ? size_style.chip_set_right : ["hover:bg-hover", size_style.chip_unset_right]
            ]}
            aria-haspopup="dialog"
            aria-expanded={open_chip_key === key}
            onkeydown={(event) => onStopKeydown(event, chip_id, key)}
            onclick={() => (open_chip_key === key ? hideDropdown(chip_id) : showDropdown(chip_id))}
          >
            <!-- With nothing picked, the chip reads like the Filter button beside it. -->
            <span class={raw ? "text-gray-900" : "font-semibold text-gray-1000"}>{field.label}</span
            >
            {#if raw}
              <!-- A value the field cannot read shows as written: the API still applies it. -->
              <span class="max-w-40 truncate font-semibold text-gray-1000">
                {value ? wording_fit.pick(listFilterWordings(field, value), size) : raw}
              </span>
            {:else}
              <IconChevronDown class={merge(size_style.icon, "text-gray-800")} />
            {/if}
          </button>
          {#if raw}
            <button
              type="button"
              tabindex={-1}
              aria-label={`Clear the ${field.label} filter`}
              class={[
                "tg-touch-target flex items-center text-gray-900 hover:text-gray-1000",
                size_style.close
              ]}
              onclick={() => setValue(key, null)}
            >
              <IconClose class={size_style.icon} />
            </button>
          {/if}
        </div>
        <DropdownPopover role="dialog" aria-label={`${field.label} filter`} verticalAlign="bottom">
          <FilterValueList
            {field}
            filter={value}
            isKeyboardOpened={is_keyboard_open}
            onchange={(next) => setValue(key, next)}
            ondone={() => hideDropdown(chip_id)}
            onnavigate={(direction) => openNeighbour(chip_id, direction)}
          />
        </DropdownPopover>
      </DropdownWrapper>
    </div>
  {/each}
{/snippet}

{#if is_search_first}
  <div class={merge("flex flex-col", classes)}>
    <div class={["flex items-center", size_style.gap]}>
      {@render searchBox()}
      {@render filterMenu()}
    </div>
    <!-- The chip row stays mounted and opens to its height, so chips that arrive together still
    fade in one after another instead of arriving with the row. -->
    <div class={["grid", chip_keys.length > 0 ? "grid-rows-[1fr]" : "grid-rows-[0fr]"]}>
      <div class="-mx-1 min-h-0 overflow-hidden px-1">
        <div class={["flex flex-wrap items-center pt-3 pb-1", size_style.gap]}>
          {@render chips()}
        </div>
      </div>
    </div>
  </div>
{:else}
  <div class={merge("flex flex-wrap items-center", size_style.gap, classes)}>
    {#if has_search_box}
      {@render searchBox()}
    {/if}
    {@render chips()}
    {#if has_menu}
      {@render filterMenu()}
    {/if}
  </div>
{/if}

<style>
  [data-tg-filter-arrival] {
    animation: filter-chip-arrival 1100ms var(--motion-ease-out) var(--filter-arrival-delay) both;
  }

  @keyframes filter-chip-arrival {
    0% {
      box-shadow: 0 0 0 0 hsla(var(--gray-1000-hsla) / 0);
    }

    20% {
      box-shadow: 0 0 0 4px hsla(var(--gray-1000-hsla) / 0.32);
    }

    100% {
      box-shadow: 0 0 0 4px hsla(var(--gray-1000-hsla) / 0);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    [data-tg-filter-arrival] {
      animation: none;
    }
  }
</style>
