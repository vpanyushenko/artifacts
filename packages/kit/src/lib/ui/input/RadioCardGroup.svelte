<script lang="ts">
  import { setContext, untrack } from "svelte";
  import { merge } from "../../utils/css.js";
  import { attachFormReset } from "./form-reset.js";
  import type { RadioCardGroupProps } from "./types.d.ts";

  const generated_id = $props.id();

  let {
    id = `radio-card-${generated_id}`,
    name = id,
    label = undefined,
    error = $bindable(""),
    defaultValue = undefined,
    value = $bindable(),
    isDisabled = false,
    form = undefined,
    class: classes = "",
    children
  }: RadioCardGroupProps<string | number> = $props();

  untrack(() => {
    if (value === undefined) value = defaultValue;
  });

  const registered_options: Set<{ input: HTMLInputElement; getValue: () => string | number }> =
    new Set();
  const ctx = $state({
    get value() {
      return value;
    },
    set value(v) {
      value = v;
    },
    get name() {
      return name;
    },
    get disabled() {
      return isDisabled;
    },
    get error() {
      return error;
    },
    get defaultValue() {
      return defaultValue;
    },
    get form() {
      return form;
    },
    register(input: HTMLInputElement, getValue: () => string | number) {
      const option = { input, getValue };

      registered_options.add(option);
      return () => registered_options.delete(option);
    }
  });

  setContext("radio-card-group", ctx);

  function syncCheckedState() {
    for (const option of registered_options) {
      option.input.checked = Object.is(value, option.getValue());
    }
  }

  function syncFormReset(fieldset: HTMLFieldSetElement) {
    return attachFormReset(
      fieldset,
      () => value,
      () => (value = defaultValue),
      syncCheckedState
    );
  }
</script>

<fieldset
  {id}
  {form}
  aria-label={label}
  disabled={isDisabled}
  class={merge("flex flex-col gap-3", classes)}
  {@attach syncFormReset}
>
  {#if label}
    <legend class="mb-1 text-sm text-gray-900">{label}</legend>
  {/if}

  {@render children?.()}

  {#if error}
    <small class="text-red-800">{error}</small>
  {/if}
</fieldset>
