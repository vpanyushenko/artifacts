<script lang="ts">
  import { untrack } from "svelte";
  import { Spinner } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { getContext, getFieldErrorDescriptionId, initFieldContext } from "./context.svelte.js";
  import FieldErrorLine from "./FieldErrorLine.svelte";
  import type { NumberProps } from "./types.d.ts";

  const generated_id = $props.id();

  let {
    id = `number-${generated_id}`,
    type = "number",
    ref = $bindable(undefined),
    value = $bindable(undefined),
    error = $bindable(""),
    isLoading = $bindable(false),
    label = undefined,
    placeholder = undefined,
    isFocused = $bindable(false),
    isDisabled = $bindable(false),
    min = undefined,
    max = undefined,
    step = "any",
    disabled = false,
    readonly = false,
    class: classes = "",
    ...props
  }: NumberProps = $props();

  const parent_context = getContext();
  const ctx =
    parent_context ||
    // On its own, with no Label, the control joins the Form it sits in itself.
    initFieldContext(
      () => (error = ""),
      untrack(() => ({
        id,
        value,
        error,
        placeholder: placeholder ?? "",
        disabled: isDisabled || Boolean(disabled),
        loading: isLoading
      }))
    );
  const input_is_disabled = $derived(isDisabled || Boolean(disabled));

  untrack(() => {
    ctx.placeholder = placeholder;
    ctx.loading = isLoading;
    ctx.disabled = isDisabled || Boolean(disabled);
    ctx.error = ctx.error || error;
    ctx.id = ctx.id !== "elmt-" ? ctx.id : id;
  });

  $effect.pre(() => {
    ctx.error = error;
    ctx.loading = isLoading;
    ctx.disabled = input_is_disabled;
  });

  $effect(() => {
    if (isFocused && ref) ref.focus();
  });
</script>

<FieldErrorLine errorIcon>
  <div class="relative w-full">
    <input
      type="number"
      bind:this={ref}
      id={ctx.id}
      bind:value
      {min}
      {max}
      {step}
      {readonly}
      name={ctx.id}
      disabled={ctx.disabled}
      class={merge(
        "tg-touch-tall tg-touch-text mt-2 block w-full min-w-12 rounded-md border-0 bg-gray-100 py-1.5 shadow-xs ring-1 ring-gray-400 ring-inset placeholder:text-gray-800 focus-visible:ring-focus focus-visible:ring-primary focus-visible:ring-inset sm:text-sm sm:leading-6",
        ctx?.label || ctx?.custom_label ? "mt-2" : "mt-0",
        // The error icon or spinner drawn at the field's end takes its own room, so the text stops
        // before it instead of running under it.
        ctx.error || ctx.loading ? "pr-10" : "",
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
      class:focus-visible:ring-red-500={ctx.error}
      {...props}
    />

    {#if ctx.loading}
      <div class="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3">
        <Spinner class="h-4 w-4 text-gray-1000"></Spinner>
      </div>
    {/if}

    {#if ctx.error}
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
</FieldErrorLine>
