<script lang="ts">
  import { untrack } from "svelte";
  import { ComboboxInput } from "../autocomplete/index.js";
  import type { OptionObject, TypeaheadInputProps } from "./types.d.ts";

  const generated_id = $props.id();

  function normalizeOption(option: string | OptionObject<string>) {
    return typeof option === "string" || typeof option === "number"
      ? { value: option, label: option }
      : option;
  }

  let {
    id = `typeahead-${generated_id}`,
    value = $bindable(""),
    textarea = $bindable(""),
    error = $bindable(""),
    isLoading = $bindable(false),
    options = $bindable([]),
    placeholder = "",
    autocomplete = "off",
    isFocused = $bindable(false),
    isDisabled = $bindable(false),
    class: classes = "",
    children,
    onselect = async (index) => {
      const option = normalizeOption(options[index]);

      return {
        value: option.value,
        label: option.label
      };
    },
    ...rest_props
  }: TypeaheadInputProps = $props();

  const max_visible_options = 10;
  let formatted_options = $derived(options.map(normalizeOption));
  let combobox_placeholder = $derived.by(() => {
    let text = "";

    if (placeholder) text = placeholder;
    else if (value.length === 0) text = "Add tags...";

    return text;
  });
  let query = $state(
    untrack(() => {
      const selected_option = options.map(normalizeOption).find((option) => option.value === value);

      return selected_option?.label?.toString() ?? value?.toString() ?? "";
    })
  );

  function scheduleErrorClear() {
    const timeout = setTimeout(() => (error = ""), 5000);

    return () => clearTimeout(timeout);
  }

  $effect(() => {
    if (!error) return;

    return scheduleErrorClear();
  });

  function getOptionValue(option: OptionObject<string>) {
    return option.value;
  }

  function getOptionLabel(option: OptionObject<string>) {
    return option.label.toString();
  }

  function includeOption() {
    return true;
  }

  async function resolveSelection(_option: unknown, index: number) {
    return await onselect(index);
  }
</script>

<ComboboxInput
  {...rest_props}
  {id}
  items={formatted_options}
  maxItems={max_visible_options}
  bind:value
  bind:query
  bind:error
  bind:isLoading
  bind:isFocused
  {isDisabled}
  getValue={getOptionValue}
  getLabel={getOptionLabel}
  filter={includeOption}
  resolve={resolveSelection}
  placeholder={combobox_placeholder}
  ariaLabel=""
  activeHint="Enter"
  {autocomplete}
  class={classes}
  footer={children}
/>
