<script lang="ts">
  import { tick, untrack } from "svelte";
  import type { Snippet } from "svelte";
  import type { HTMLTextareaAttributes } from "svelte/elements";
  import { CHIP_COLORS } from "../../utils/colors.js";
  import { merge } from "../../utils/css.js";
  import type { ChipColor } from "../../utils/types.d.ts";
  import Chip from "../chip/Chip.svelte";
  import { getFieldErrorDescriptionId, initFieldContext } from "../input/context.svelte.js";
  import FieldErrorLine from "../input/FieldErrorLine.svelte";
  import Spinner from "../loading/Spinner.svelte";
  import KeyboardShortcut from "../shortcuts/KeyboardShortcut.svelte";
  import AutocompleteList from "./AutocompleteList.svelte";
  import AutocompleteOption from "./AutocompleteOption.svelte";
  import AutocompletePopover from "./AutocompletePopover.svelte";
  import AutocompleteRoot from "./AutocompleteRoot.svelte";
  import AutocompleteTextarea from "./AutocompleteTextarea.svelte";

  const generated_id = $props.id();

  type Props = {
    id?: string;
    items?: any[];
    value?: any[];
    query?: string;
    error?: string;
    isLoading?: boolean;
    isDisabled?: boolean | ((item: any, index: number) => boolean);
    isFocused?: boolean;
    getValue?: (item: any, index: number) => any;
    getLabel?: (item: any, index: number) => string;
    getKey?: (item: any, index: number) => string;
    getColor?: (item: any | undefined, value: any) => ChipColor;
    filter?: (item: any, query: string, index: number) => boolean;
    allowCustomValue?: boolean;
    createValue?: (query: string) => any;
    placeholder?: string;
    ariaLabel?: string;
    activeHint?: string;
    onfocus?: HTMLTextareaAttributes["onfocus"];
    oninput?: HTMLTextareaAttributes["oninput"];
    onkeydown?: HTMLTextareaAttributes["onkeydown"];
    onselect?: (item: any, index: number) => void | Promise<void>;
    oncreate?: (value: any, query: string) => void | Promise<void>;
    onremove?: (value: any) => void | Promise<void>;
    option?: Snippet<[any, number]>;
    footer?: Snippet;
    empty?: Snippet;
    emptyLabel?: string;
    class?: string;
  } & Omit<
    HTMLTextareaAttributes,
    | "autocomplete"
    | "children"
    | "class"
    | "disabled"
    | "id"
    | "onfocus"
    | "oninput"
    | "onkeydown"
    | "onselect"
    | "placeholder"
    | "rows"
    | "value"
  >;

  let {
    id = `tag-combobox-${generated_id}`,
    items = [],
    value = $bindable([]),
    query = $bindable(""),
    error = $bindable(""),
    isLoading = $bindable(false),
    isDisabled = $bindable(false),
    isFocused = $bindable(false),
    getValue = (item) => item?.value ?? item?.id ?? item,
    getLabel = (item) => String(item?.label ?? item),
    getKey = (item, index) =>
      String(item?.id ?? item?.value ?? `${getLabel(item, index)}-${index}`),
    getColor = getDefaultColor,
    filter = (item, input, index) =>
      getLabel(item, index).toLowerCase().includes(input.trim().toLowerCase()),
    allowCustomValue = false,
    createValue = (input) => input,
    placeholder = "Add a tag",
    ariaLabel = "",
    activeHint = "",
    onselect = () => {},
    oncreate = () => {},
    onremove = () => {},
    option,
    footer,
    empty,
    emptyLabel = "No options available",
    class: classes = "",
    name = undefined,
    "aria-label": consumer_aria_label = undefined,
    "aria-describedby": consumer_aria_describedby = undefined,
    "aria-invalid": consumer_aria_invalid = undefined,
    onfocus: consumer_onfocus,
    oninput: consumer_oninput,
    onkeydown: consumer_onkeydown,
    ...props
  }: Props = $props();

  // On its own, with no Label, the control joins the Form it sits in itself.
  const ctx = initFieldContext(() => (error = ""), {
    id: untrack(() => id),
    error: untrack(() => error),
    value: untrack(() => value),
    disabled: untrack(() => Boolean(isDisabled)),
    loading: untrack(() => isLoading),
    placeholder: untrack(() => placeholder)
  });

  type Entry = { item: any; source_index: number; is_created?: boolean };

  let input_element: HTMLTextAreaElement | undefined = $state();
  let container_element: HTMLDivElement | undefined = $state();
  let is_open = $state(false);
  let accessible_label = $derived(ariaLabel || consumer_aria_label || ctx.label || "Tags");
  let indexed_items = $derived(items.map((item, source_index) => ({ item, source_index })));
  let visible_entries: Entry[] = $derived(
    indexed_items.filter(
      ({ item, source_index }) =>
        !value.includes(getValue(item, source_index)) && filter(item, query, source_index)
    )
  );
  // The typed text as the list's last entry, so Enter can add it once it is highlighted: offered
  // while custom values are allowed, unless a suggestion reads the same or it is already chosen.
  // Nor is it offered when it reads as an item that cannot be picked, listed or filtered out, so
  // typed text never adds a disabled item's value.
  let created_entry: Entry | null = $derived.by(() => {
    if (!allowCustomValue || !query) return null;

    const created_value = createValue(query);

    if (value.includes(created_value)) return null;

    function matchesTypedText({ item, source_index }: Entry) {
      return (
        getLabel(item, source_index) === query || getValue(item, source_index) === created_value
      );
    }

    const is_suggested = visible_entries.some(matchesTypedText);
    const is_disabled_item = indexed_items.some(
      (entry) => matchesTypedText(entry) && itemIsDisabled(entry)
    );

    return is_suggested || is_disabled_item
      ? null
      : { item: query, source_index: -1, is_created: true };
  });
  let listed_entries = $derived(
    created_entry ? [...visible_entries, created_entry] : visible_entries
  );
  // The guidance only reads while nothing is chosen; beside chips it would read as one of them.
  let shown_placeholder = $derived(value.length === 0 ? placeholder : "Add");
  let selected_items = $derived(
    value.map((selected_value) => {
      const entry = indexed_items.find(
        ({ item, source_index }) => getValue(item, source_index) === selected_value
      );

      return { value: selected_value, entry };
    })
  );

  function getDefaultColor(item: any): ChipColor {
    const color = item?.color;

    return typeof color === "string" && Object.prototype.hasOwnProperty.call(CHIP_COLORS, color)
      ? (color as ChipColor)
      : "primary";
  }

  $effect.pre(() => {
    ctx.error = error;
    ctx.value = value;
    ctx.loading = isLoading;
    ctx.disabled = typeof isDisabled === "boolean" ? isDisabled : false;
    ctx.placeholder = placeholder;
    ctx.id = ctx.id && !ctx.id.startsWith("elmt-") ? ctx.id : id;
  });

  $effect(() => {
    if (isFocused && input_element) input_element.focus();
  });

  $effect(() => {
    query = query.replace(/[\r\n]+/g, "");
  });

  $effect(() => {
    adjustInputSize();
  });

  function adjustInputSize() {
    if (!input_element || !container_element) return;

    const container_width = container_element.offsetWidth;
    const tags_width = Array.from(container_element.querySelectorAll(".tag")).reduce(
      (total, tag) => total + (tag instanceof HTMLElement ? tag.offsetWidth : 0) + 4,
      0
    );

    const available_width = container_width - tags_width - 20;

    input_element.style.width = available_width < 60 ? "100%" : "auto";
    input_element.style.height = "auto";
    input_element.style.height = `${input_element.scrollHeight}px`;
  }

  // A predicate decides every suggestion; otherwise an item that carries `disabled: true` cannot be
  // picked, as in AutocompleteRoot.
  function itemIsDisabled(entry: Entry) {
    if (entry.is_created) return isDisabled === true;
    if (typeof isDisabled === "function") return isDisabled(entry.item, entry.source_index);

    return isDisabled || entry.item?.disabled === true;
  }

  function selectItem(entry: Entry) {
    if (entry.is_created) {
      void addCustomValue();
      return true;
    }

    const next_value = getValue(entry.item, entry.source_index);

    if (value.includes(next_value)) return false;

    value = [...value, next_value];
    query = "";
    void onselect(entry.item, entry.source_index);
    void tick().then(adjustInputSize);
    return true;
  }

  async function removeItem(selected_value: any) {
    value = value.filter((candidate) => candidate !== selected_value);
    input_element?.focus({ preventScroll: true });
    await onremove(selected_value);
    await Promise.resolve();
    adjustInputSize();
  }

  async function addCustomValue() {
    const label = query;

    if (!allowCustomValue || !label) return false;

    const next_value = createValue(label);

    if (value.includes(next_value)) return false;

    value = [...value, next_value];
    query = "";
    await oncreate(next_value, label);
    await Promise.resolve();
    adjustInputSize();
    return true;
  }

  async function handleInput(event: Event & { currentTarget: EventTarget & HTMLTextAreaElement }) {
    adjustInputSize();
    await consumer_oninput?.(event);
  }

  function handleFocus(event: FocusEvent & { currentTarget: HTMLTextAreaElement }) {
    if (!event.isTrusted) ctx.error = "";

    consumer_onfocus?.(event);
  }

  function handleBeforeKeydown(event: KeyboardEvent & { currentTarget: HTMLTextAreaElement }) {
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;

    if (event.key === "Backspace" && !query && value.length > 0) {
      event.preventDefault();
      void removeItem(value[value.length - 1]);
      return;
    }

    // Enter picks the highlighted entry, the typed text's among them. With the list closed, or
    // nothing in it to pick, Enter adds the typed text when the list would offer it.
    if (event.key === "Enter" && !event.shiftKey && allowCustomValue) {
      if (is_open && listed_entries.some((entry) => !itemIsDisabled(entry))) return;

      event.preventDefault();

      if (created_entry) void addCustomValue();
    }
  }
</script>

<FieldErrorLine>
  <AutocompleteRoot
    id={`${id}-autocomplete`}
    items={listed_entries}
    bind:isOpen={is_open}
    isDisabled={itemIsDisabled}
    closeOnSelect={false}
    openWhenEmpty
    onselect={selectItem}
  >
    <div
      bind:this={container_element}
      class:text-red-800={ctx.error}
      class:ring-red-800={ctx.error}
      class={merge(
        "tg-touch-tall relative flex min-h-9 w-full flex-wrap items-center gap-1 rounded-md bg-gray-100 p-1.5 shadow-xs ring-1 ring-gray-400 ring-inset has-focus-visible:ring-focus has-focus-visible:ring-primary has-focus-visible:ring-inset",
        ctx.error ? "has-focus-visible:ring-red-500" : "",
        ctx.error || ctx.label || ctx.custom_label ? "mt-2" : "mt-0",
        ctx.disabled || ctx.loading ? "cursor-not-allowed text-gray-800" : "",
        classes
      )}
    >
      {#each selected_items as selected, selected_index (`${selected.value}-${selected_index}`)}
        <span class="tag inline-flex">
          <Chip
            label={selected.entry
              ? getLabel(selected.entry.item, selected.entry.source_index)
              : String(selected.value)}
            color={getColor(selected.entry?.item, selected.value)}
            ondelete={(event) => {
              event.preventDefault();
              void removeItem(selected.value);
            }}
          />
        </span>
      {/each}

      <AutocompleteTextarea
        {...props}
        id={ctx.id}
        name={name ?? ctx.id}
        rows={1}
        bind:element={input_element}
        bind:value={query}
        disabled={ctx.disabled || ctx.loading}
        variant="inline"
        ariaLabel={accessible_label}
        placeholder={shown_placeholder}
        openOnFocus
        commitOnShiftEnter
        class="overflow-hidden px-1.5 leading-6"
        aria-invalid={ctx.error ? "true" : consumer_aria_invalid}
        aria-describedby={[consumer_aria_describedby, getFieldErrorDescriptionId(ctx)]
          .filter(Boolean)
          .join(" ") || undefined}
        onfocus={handleFocus}
        oninput={handleInput}
        onbeforekeydown={handleBeforeKeydown}
        onkeydown={consumer_onkeydown}
      />

      {#if ctx.loading}
        <div class="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3">
          <Spinner class="h-4 w-4" />
        </div>
      {:else if ctx.error}
        <div class="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3">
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
      {/if}
    </div>

    <AutocompletePopover>
      <AutocompleteList ariaLabel={`${accessible_label} suggestions`} class="min-h-px" {activeHint}>
        {#if listed_entries.length}
          {#each listed_entries as entry, index (entry.is_created ? "created" : `${getKey(entry.item, entry.source_index)}-${entry.source_index}`)}
            <AutocompleteOption item={entry} {index}>
              {#if entry.is_created}
                <span class="min-w-0 truncate">Add “{entry.item}”</span>
              {:else if option}
                {@render option(entry.item, entry.source_index)}
              {:else}
                <span>{getLabel(entry.item, entry.source_index)}</span>
              {/if}

              {#if activeHint}
                <!-- Never shown: it keeps the room the list draws the hint in, on the highlight. -->
                <span class="tg-autocomplete-active-hint invisible ml-auto inline-flex shrink-0">
                  <KeyboardShortcut label={activeHint} hideOnTouch={false} />
                </span>
              {/if}
            </AutocompleteOption>
          {/each}
        {/if}
      </AutocompleteList>

      {#if listed_entries.length === 0 && empty}
        {@render empty()}
      {:else if listed_entries.length === 0}
        <p class="px-3 py-2 text-sm text-gray-600">{emptyLabel}</p>
      {/if}

      {#if footer}
        {@render footer()}
      {/if}
    </AutocompletePopover>
  </AutocompleteRoot>
</FieldErrorLine>
