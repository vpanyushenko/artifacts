<script lang="ts">
  import { getContext } from "svelte";
  import { merge } from "../../utils/css.js";
  import type { RadioCardOptionProps } from "./types.d.ts";

  const generated_id = $props.id();

  let {
    value,
    label,
    hint,
    isDisabled = false,
    class: classes = "",
    children
  }: RadioCardOptionProps<string | number> = $props();

  const ctx: {
    value?: string | number;
    name: string;
    disabled: boolean;
    error: string;
    defaultValue?: string | number;
    form?: string;
    register?: (input: HTMLInputElement, getValue: () => string | number) => () => void;
  } = getContext("radio-card-group");

  const input_id = `radio-card-option-${generated_id}`;
  let is_selected = $derived(ctx?.value === value);
  let is_disabled = $derived(isDisabled || (ctx?.disabled ?? false));

  function registerInput(input: HTMLInputElement) {
    return ctx?.register?.(input, () => value);
  }
</script>

<label
  for={input_id}
  class={merge(
    // Its radio is for screen readers alone, so the card shows the radio's keyboard focus.
    "relative block rounded-lg border bg-background-200 px-6 py-4 shadow-xs focus:outline-hidden sm:flex sm:justify-between has-focus-visible:ring-focus has-focus-visible:ring-primary",
    is_selected ? "border-primary" : "border-gray-300",
    is_disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer",
    classes
  )}
>
  <input
    id={input_id}
    type="radio"
    name={ctx?.name}
    form={ctx?.form}
    {value}
    checked={is_selected}
    defaultChecked={Object.is(ctx?.defaultValue, value)}
    disabled={is_disabled}
    class="sr-only"
    {@attach registerInput}
    onchange={() => {
      if (!is_disabled && ctx) ctx.value = value;
    }}
  />

  <span class="flex w-full flex-col text-sm">
    {#if label || hint}
      <span class="flex w-full items-center justify-between gap-2">
        <span class="font-medium text-gray-1000">
          {label}
          {#if hint}
            <span class="ml-1 font-normal text-gray-900">{hint}</span>
          {/if}
        </span>
      </span>
    {/if}

    {#if children}
      <span class="mt-1 flex w-full flex-col gap-1 text-gray-900">
        {@render children()}
      </span>
    {/if}
  </span>
</label>
