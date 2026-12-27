<script lang="ts">
  import { untrack } from "svelte";
  import { Spinner } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { getFieldErrorDescriptionId, initFieldContext } from "./context.svelte.js";
  import FieldErrorLine from "./FieldErrorLine.svelte";
  import type { TextareaProps } from "./types.d.ts";

  const generated_id = $props.id();

  let {
    id = `textarea-${generated_id}`,
    value = $bindable(""),
    error = $bindable(""),
    isLoading = $bindable(false),
    placeholder = "",
    isFocused = $bindable(false),
    isDisabled = $bindable(false),
    rows = 4,
    class: classes = "",
    ...props
  }: TextareaProps = $props();

  let element: HTMLTextAreaElement | undefined;
  const initial_id = untrack(() => id);
  const initial_placeholder = untrack(() => placeholder);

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
  ctx.error = ctx.error || error;
  ctx.id = ctx.id && !ctx.id.startsWith("elmt-") ? ctx.id : initial_id;

  $effect.pre(() => {
    ctx.error = error;
    ctx.value = value;
    ctx.loading = isLoading;
    ctx.disabled = isDisabled;
    ctx.placeholder = placeholder;
  });

  $effect(() => {
    if (isFocused && element) element.focus();
  });
</script>

<FieldErrorLine errorIcon>
  <div class="relative w-full">
    <textarea
      bind:this={element}
      id={ctx.id}
      name={ctx.id}
      disabled={ctx.disabled}
      {rows}
      class={merge(
        "tg-touch-tall tg-touch-text block w-full rounded-md border-0 bg-gray-100 py-1.5 shadow-xs ring-1 ring-gray-400 ring-inset placeholder:text-gray-800 focus-visible:ring-focus focus-visible:ring-primary focus-visible:ring-inset sm:text-sm sm:leading-6",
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
      bind:value
      {...props}
      onfocus={(event) => {
        if (!event.isTrusted) {
          ctx.error = "";
        }

        if (props?.onfocus) {
          props.onfocus(event);
        }
      }}></textarea>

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
