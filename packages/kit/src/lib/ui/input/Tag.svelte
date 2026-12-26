<script lang="ts">
  import { tick } from "svelte";
  import { fuzzyMatchAndSort } from "../../utils/fuzzy.js";
  import { TagComboboxInput } from "../autocomplete/index.js";
  import type { TagInputProps, TagOptionObject } from "./types.d.ts";

  const generated_id = $props.id();

  function normalizeOption(option: string | TagOptionObject) {
    return typeof option === "string" ? { value: option, label: option } : option;
  }

  let {
    id = `tag-${generated_id}`,
    value = $bindable([]),
    error = $bindable(""),
    isLoading = $bindable(false),
    options = $bindable([]),
    onlyUseOptions = false,
    placeholder = "",
    isFocused = $bindable(false),
    isDisabled = $bindable(false),
    class: classes = "",
    children,
    onselect: consumer_onselect,
    ...props
  }: TagInputProps = $props();

  let query = $state("");
  let normalized_options = $derived(options.map(normalizeOption));
  let available_options = $derived(
    normalized_options.filter((option) => !value.includes(option.value))
  );
  // An option whose value or label is the typed text is listed even when the fuzzy match on labels
  // misses it, so typing a disabled option's value shows that option instead of adding the value.
  let ranked_options = $derived.by(() => {
    const ranked = fuzzyMatchAndSort(query, available_options, 0.5);
    const named = available_options.filter(
      (option) => (option.value === query || option.label === query) && !ranked.includes(option)
    );

    return [...named, ...ranked];
  });
  let selected_options = $derived(
    value.flatMap((selected_value) => {
      const option = normalized_options.find((candidate) => candidate.value === selected_value);

      return option ? [option] : [];
    })
  );
  let combobox_items = $derived([...selected_options, ...ranked_options]);

  function getOptionValue(option: TagOptionObject) {
    return option.value;
  }

  function getOptionLabel(option: TagOptionObject) {
    return option.label;
  }

  function includeOption() {
    return true;
  }

  function addCreatedOption(next_value: string, label: string) {
    if (normalized_options.some((option) => option.value === next_value)) return;

    options = [...options, { value: next_value, label }];
  }

  function handleNativeSelect(event: Event) {
    consumer_onselect?.(event as Event & { currentTarget: EventTarget & HTMLTextAreaElement });
  }

  function forwardNativeSelect(node: HTMLDivElement) {
    let textarea_element: HTMLTextAreaElement | null = null;
    let disposed = false;

    void tick().then(() => {
      if (disposed) return;

      textarea_element = node.querySelector("textarea");
      textarea_element?.addEventListener("select", handleNativeSelect);
    });

    return () => {
      disposed = true;
      textarea_element?.removeEventListener("select", handleNativeSelect);
    };
  }
</script>

<!-- An option's caption sits at the right of its row; a disabled option's caption dims with it. -->
{#snippet tagOption(option: TagOptionObject)}
  <span class="min-w-0 truncate">{option.label}</span>
  {#if option.caption}
    <span class="ml-auto shrink-0 pl-3 text-xs tabular-nums" class:text-gray-800={!option.disabled}
      >{option.caption}</span
    >
  {/if}
{/snippet}

<div class="w-full" {@attach forwardNativeSelect}>
  <TagComboboxInput
    {...props}
    {id}
    items={combobox_items}
    bind:value
    bind:query
    bind:error
    bind:isLoading
    bind:isFocused
    {isDisabled}
    getValue={getOptionValue}
    getLabel={getOptionLabel}
    filter={includeOption}
    allowCustomValue={!onlyUseOptions}
    placeholder={placeholder || "Add tags..."}
    ariaLabel=""
    oncreate={addCreatedOption}
    option={tagOption}
    footer={children}
    class={classes}
  />
</div>
