<script lang="ts">
  import { untrack } from "svelte";
  import { merge } from "../../utils/css.js";
  import { getFieldErrorDescriptionId, initFieldContext } from "./context.svelte.js";
  import FieldErrorLine from "./FieldErrorLine.svelte";
  import type { RangeInputProps } from "./types.d.ts";

  const generated_id = $props.id();

  let {
    id = `range-${generated_id}`,
    min = $bindable(0),
    max = $bindable(100),
    value = $bindable(min),
    step = $bindable(1),
    class: classes = "",
    isFocused = $bindable(false),
    isDisabled = $bindable(false),
    error = $bindable(""),
    thumb = $bindable("circle"), // Default thumb is circle, can be 'rectangle' too
    ...rest
  }: RangeInputProps = $props();

  let element: HTMLInputElement | undefined;
  const initial_id = untrack(() => id);

  // On its own, with no Label, the control joins the Form it sits in itself.
  const ctx = initFieldContext(() => (error = ""), {
    id: initial_id,
    error,
    value,
    disabled: isDisabled,
    loading: false,
    placeholder: ""
  });

  ctx.disabled = isDisabled;
  ctx.error = ctx.error || error;
  ctx.id = ctx.id !== "elmt-" ? ctx.id : initial_id;

  $effect(() => {
    if (isFocused && element) element.focus();
  });

  $effect.pre(() => {
    ctx.error = error;
    ctx.value = value;
    ctx.disabled = isDisabled;
  });
</script>

<FieldErrorLine>
  <div class="flex h-5 w-full items-center">
    <input
      bind:this={element}
      type="range"
      {id}
      name={id}
      {min}
      {max}
      bind:value
      {step}
      class={merge(
        // Keyboard focus rings the track, as a switch's does, never in the browser's own outline.
        "h-2 w-full appearance-none rounded-full border-2 border-transparent bg-gray-200 focus-visible:ring-focus focus-visible:outline-hidden",
        ctx.error ? "focus-visible:ring-red-500" : "focus-visible:ring-primary",
        ctx.disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
        ctx.error ? "ring-2 ring-red-800" : "",
        thumb === "rectangle" ? "thumb-rectangle" : "thumb-circle",
        classes
      )}
      disabled={ctx.disabled}
      aria-invalid={ctx.error ? "true" : undefined}
      aria-describedby={getFieldErrorDescriptionId(ctx)}
      {...rest}
    />
  </div>
</FieldErrorLine>

<style>
  @reference "../../app.css";

  /* Reset margin and padding */
  input[type="range"] {
    margin: 0;
    padding: 0;
    display: block;
  }

  /* Circle thumb (default) */
  input[type="range"].thumb-circle::-webkit-slider-thumb {
    @apply h-5 w-5 cursor-grab appearance-none rounded-full bg-primary;
  }

  input[type="range"].thumb-circle::-moz-range-thumb {
    @apply h-5 w-5 cursor-grab rounded-full border-none bg-primary;
  }

  input[type="range"].thumb-circle:active::-webkit-slider-thumb {
    @apply cursor-grabbing;
  }

  input[type="range"].thumb-circle:active::-moz-range-thumb {
    @apply cursor-grabbing;
  }

  /* Rectangle thumb */
  input[type="range"].thumb-rectangle::-webkit-slider-thumb {
    @apply h-5 w-3 cursor-grab appearance-none rounded-xs bg-primary;
    background-image: linear-gradient(
      to right,
      transparent calc(33% - 0.5px),
      color-mix(in srgb, var(--background-100) 70%, transparent) calc(33% - 0.5px),
      color-mix(in srgb, var(--background-100) 70%, transparent) calc(33% + 0.5px),
      transparent calc(33% + 0.5px),
      transparent calc(67% - 0.5px),
      color-mix(in srgb, var(--background-100) 70%, transparent) calc(67% - 0.5px),
      color-mix(in srgb, var(--background-100) 70%, transparent) calc(67% + 0.5px),
      transparent calc(67% + 0.5px)
    );
    background-position: center;
    background-size: 100% 60%;
    background-repeat: no-repeat;
  }

  input[type="range"].thumb-rectangle::-moz-range-thumb {
    @apply h-5 w-3 cursor-grab rounded-xs border-none bg-primary;
    background-image: linear-gradient(
      to right,
      transparent calc(33% - 0.5px),
      color-mix(in srgb, var(--background-100) 70%, transparent) calc(33% - 0.5px),
      color-mix(in srgb, var(--background-100) 70%, transparent) calc(33% + 0.5px),
      transparent calc(33% + 0.5px),
      transparent calc(67% - 0.5px),
      color-mix(in srgb, var(--background-100) 70%, transparent) calc(67% - 0.5px),
      color-mix(in srgb, var(--background-100) 70%, transparent) calc(67% + 0.5px),
      transparent calc(67% + 0.5px)
    );
    background-position: center;
    background-size: 100% 60%;
    background-repeat: no-repeat;
  }

  input[type="range"].thumb-rectangle:active::-webkit-slider-thumb {
    @apply cursor-grabbing;
  }

  input[type="range"].thumb-rectangle:active::-moz-range-thumb {
    @apply cursor-grabbing;
  }

  input[type="range"]:disabled::-webkit-slider-thumb {
    @apply cursor-not-allowed;
  }

  input[type="range"]:disabled::-moz-range-thumb {
    @apply cursor-not-allowed;
  }
</style>
