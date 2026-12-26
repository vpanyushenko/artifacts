<script lang="ts">
  import { untrack } from "svelte";
  import type { Snippet } from "svelte";
  import type { HTMLInputAttributes } from "svelte/elements";
  import { merge } from "../../utils/css.js";
  import { getFieldErrorDescriptionId, initFieldContext } from "../input/context.svelte.js";
  import FieldErrorLine from "../input/FieldErrorLine.svelte";
  import Spinner from "../loading/Spinner.svelte";
  import KeyboardShortcut from "../shortcuts/KeyboardShortcut.svelte";
  import AutocompleteInput from "./AutocompleteInput.svelte";
  import AutocompleteList from "./AutocompleteList.svelte";
  import AutocompleteOption from "./AutocompleteOption.svelte";
  import AutocompletePopover from "./AutocompletePopover.svelte";
  import AutocompleteRoot from "./AutocompleteRoot.svelte";

  const generated_id = $props.id();

  type ResolvedComboboxValue = {
    value: any;
    label: string;
    [key: string]: any;
  };

  type PreparedComboboxSelection = {
    resolved: ResolvedComboboxValue;
    request: number;
    startingValue: any;
    startingQuery: string;
  };

  type Props = {
    id?: string;
    items?: any[];
    value?: any;
    query?: string;
    error?: string;
    isLoading?: boolean;
    isDisabled?: boolean | ((item: any, index: number) => boolean);
    isFocused?: boolean;
    getValue?: (item: any, index: number) => any;
    getLabel?: (item: any, index: number) => string;
    getKey?: (item: any, index: number) => string;
    filter?: (item: any, query: string, index: number) => boolean;
    maxItems?: number;
    resolve?: (
      item: any,
      index: number
    ) =>
      | false
      | null
      | undefined
      | ResolvedComboboxValue
      | Promise<false | null | undefined | ResolvedComboboxValue>;
    placeholder?: string;
    ariaLabel?: string;
    activeHint?: string;
    autocomplete?: HTMLInputAttributes["autocomplete"];
    commitOnTab?: boolean;
    showEmpty?: boolean;
    emptyLabel?: string;
    onfocus?: HTMLInputAttributes["onfocus"];
    oninput?: HTMLInputAttributes["oninput"];
    onbeforekeydown?: (event: KeyboardEvent & { currentTarget: HTMLInputElement }) => void;
    onkeydown?: HTMLInputAttributes["onkeydown"];
    onselect?: (item: any, index: number, resolved: ResolvedComboboxValue) => void | Promise<void>;
    option?: Snippet<[any, number]>;
    footer?: Snippet;
    empty?: Snippet;
    class?: string;
  } & Omit<
    HTMLInputAttributes,
    | "autocomplete"
    | "children"
    | "class"
    | "disabled"
    | "id"
    | "onbeforekeydown"
    | "onfocus"
    | "oninput"
    | "onkeydown"
    | "onselect"
    | "placeholder"
    | "type"
    | "value"
  >;

  let {
    id = `combobox-${generated_id}`,
    items = [],
    value = $bindable(""),
    query = $bindable(""),
    error = $bindable(""),
    isLoading = $bindable(false),
    isDisabled = false,
    isFocused = $bindable(false),
    getValue = (item) => item?.value ?? item?.id ?? item,
    getLabel = (item) => String(item?.label ?? item),
    getKey = (item, index) =>
      String(item?.id ?? item?.value ?? `${getLabel(item, index)}-${index}`),
    filter = (item, input, index) =>
      getLabel(item, index).toLowerCase().includes(input.trim().toLowerCase()),
    maxItems = Infinity,
    resolve = async (item, index) => ({
      value: getValue(item, index),
      label: getLabel(item, index)
    }),
    placeholder = "",
    ariaLabel = "",
    activeHint = "",
    autocomplete = "off",
    commitOnTab = false,
    showEmpty = false,
    emptyLabel = "No options available",
    oninput = () => {},
    onselect = () => {},
    option,
    footer,
    empty,
    class: classes = "",
    name = undefined,
    "aria-label": consumer_aria_label = undefined,
    "aria-describedby": consumer_aria_describedby = undefined,
    "aria-invalid": consumer_aria_invalid = undefined,
    onbeforekeydown: consumer_onbeforekeydown,
    onfocus: consumer_onfocus,
    onkeydown: consumer_onkeydown,
    ...props
  }: Props = $props();

  const initial_id = untrack(() => id);
  // On its own, with no Label, the control joins the Form it sits in itself.
  const ctx = initFieldContext(() => (error = ""), {
    id: initial_id,
    value: untrack(() => value),
    error: untrack(() => error),
    disabled: untrack(() => Boolean(isDisabled)),
    loading: untrack(() => isLoading),
    placeholder: untrack(() => placeholder)
  });

  let input_element: HTMLInputElement | undefined = $state();
  let is_open = $state(false);
  let resolution_request = 0;
  let committed_value = untrack(() => value);
  let accessible_label = $derived(ariaLabel || consumer_aria_label || ctx.label || "Combobox");
  let indexed_items = $derived(items.map((item, source_index) => ({ item, source_index })));
  let visible_entries = $derived(
    indexed_items
      .filter(({ item, source_index }) => filter(item, query, source_index))
      .slice(0, maxItems)
  );

  $effect.pre(() => {
    ctx.error = error;
    ctx.value = value;
    ctx.loading = isLoading;
    ctx.disabled = typeof isDisabled === "boolean" ? isDisabled : false;
    ctx.placeholder = placeholder;
    ctx.id = ctx.id && !ctx.id.startsWith("elmt-") ? ctx.id : id;
  });

  $effect(() => {
    if (Object.is(value, committed_value)) return;

    committed_value = value;

    const index = items.findIndex((item, item_index) =>
      Object.is(getValue(item, item_index), value)
    );

    query = index >= 0 ? getLabel(items[index], index) : (value?.toString?.() ?? "");
  });

  $effect(() => {
    if (!is_open) resolution_request += 1;
  });

  $effect.pre(() => {
    value;
    query;
    indexed_items;
    isDisabled;
    resolution_request += 1;
  });

  $effect(() => {
    if (isFocused && input_element) input_element.focus();
  });

  function itemIsDisabled(entry: { item: any; source_index: number }) {
    return typeof isDisabled === "function"
      ? isDisabled(entry.item, entry.source_index)
      : isDisabled;
  }

  function selectionIsCurrent(
    entry: { item: any; source_index: number },
    request: number,
    startingValue: any,
    startingQuery: string
  ) {
    if (
      request !== resolution_request ||
      !is_open ||
      !Object.is(value, startingValue) ||
      query !== startingQuery ||
      entry.source_index < 0 ||
      entry.source_index >= items.length
    ) {
      return false;
    }

    const current_item = items[entry.source_index];

    return (
      Object.is(current_item, entry.item) &&
      !itemIsDisabled({ item: current_item, source_index: entry.source_index })
    );
  }

  async function handleInput(event: Event & { currentTarget: EventTarget & HTMLInputElement }) {
    resolution_request += 1;
    await oninput?.(event);
  }

  function handleFocus(event: FocusEvent & { currentTarget: HTMLInputElement }) {
    if (!event.isTrusted) ctx.error = "";

    consumer_onfocus?.(event);
  }

  async function prepareSelection(entry: { item: any; source_index: number }) {
    const request = ++resolution_request;
    const starting_value = value;
    const starting_query = query;
    const resolved = await resolve(entry.item, entry.source_index);

    if (
      !selectionIsCurrent(entry, request, starting_value, starting_query) ||
      resolved === false ||
      resolved === null ||
      resolved === undefined
    ) {
      return false;
    }

    return {
      resolved,
      request,
      startingValue: starting_value,
      startingQuery: starting_query
    };
  }

  function commitSelection(
    entry: { item: any; source_index: number },
    _index: number,
    prepared: PreparedComboboxSelection
  ) {
    if (
      !selectionIsCurrent(entry, prepared.request, prepared.startingValue, prepared.startingQuery)
    ) {
      return false;
    }

    const resolved = prepared.resolved;

    committed_value = resolved.value;
    value = resolved.value;
    query = resolved.label;
    void onselect(entry.item, entry.source_index, resolved);
    return true;
  }
</script>

<FieldErrorLine>
  <AutocompleteRoot
    id={`${id}-autocomplete`}
    items={visible_entries}
    bind:isOpen={is_open}
    isDisabled={itemIsDisabled}
    {commitOnTab}
    openWhenEmpty={isLoading || showEmpty}
    resolve={prepareSelection}
    onselect={commitSelection}
  >
    <div class={merge("relative w-full", ctx?.label || ctx?.custom_label ? "mt-2" : "mt-0")}>
      <AutocompleteInput
        {...props}
        id={ctx.id}
        name={name ?? ctx.id}
        bind:element={input_element}
        bind:value={query}
        disabled={ctx.disabled || ctx.loading}
        {placeholder}
        ariaLabel={accessible_label}
        {autocomplete}
        class={merge(
          ctx.error ? "text-red-800 ring-red-800 focus-visible:ring-red-500" : "",
          ctx.disabled || ctx.loading ? "cursor-not-allowed text-gray-800" : "text-gray-1000",
          classes
        )}
        aria-invalid={ctx.error ? "true" : consumer_aria_invalid}
        aria-describedby={[consumer_aria_describedby, getFieldErrorDescriptionId(ctx)]
          .filter(Boolean)
          .join(" ") || undefined}
        onfocus={handleFocus}
        oninput={handleInput}
        onbeforekeydown={consumer_onbeforekeydown}
        onkeydown={consumer_onkeydown}
      />

      {#if ctx.loading}
        <div class="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3">
          <Spinner class="h-4 w-4 text-gray-1000" />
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
        {#if visible_entries.length}
          {#each visible_entries as entry, index (`${getKey(entry.item, entry.source_index)}-${entry.source_index}`)}
            <AutocompleteOption item={entry} {index}>
              {#if option}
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

      {#if visible_entries.length === 0 && isLoading}
        <p class="px-3 py-2 text-sm text-gray-600" role="status">Loading options...</p>
      {:else if visible_entries.length === 0 && empty}
        {@render empty()}
      {:else if visible_entries.length === 0}
        <p class="px-3 py-2 text-sm text-gray-600">{emptyLabel}</p>
      {/if}

      {#if footer}
        {@render footer()}
      {/if}
    </AutocompletePopover>
  </AutocompleteRoot>
</FieldErrorLine>
