<script lang="ts">
  import { untrack } from "svelte";
  import { merge } from "../../utils/css.js";
  import { getContext, initContext } from "./context.svelte.js";
  import { attachFormReset } from "./form-reset.js";
  import GroupError from "./GroupError.svelte";
  import type { RadioGroupProps } from "./types.d.ts";

  // Keyboard focus rings a frame 2px out from the circle, the gap between left clear, as a
  // Checkbox's: a ring set off from the circle itself paints the gap, and an outline is drawn in
  // whole device pixels, 1px of --focus-ring-width's 1.5 on a 1x screen.
  const FOCUS_FRAME_CLASS =
    "-m-0.5 inline-flex rounded-full p-0.5 align-middle has-focus-visible:ring-focus";

  const generated_id = $props.id();

  let {
    id = `radio-${generated_id}`,
    defaultValue = undefined,
    value = $bindable(),
    options = $bindable([]),
    error = $bindable(""),
    label = undefined,
    showErrorLabel = true,
    isFocused = $bindable(false),
    isDisabled = $bindable(false),
    class: classes = "",
    ...props
  }: RadioGroupProps<string | number> = $props();

  let element: HTMLFieldSetElement | undefined;
  const initial_id = untrack(() => id);

  untrack(() => {
    if (value === undefined) value = defaultValue;
  });

  const ctx =
    getContext() ||
    initContext({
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
    if (isFocused && element) element.querySelector("input")?.focus();
  });

  $effect.pre(() => {
    ctx.error = error;
    ctx.value = value;
    ctx.disabled = isDisabled;
  });

  let formatted_options = $derived.by(() => {
    return options.map((option) => {
      if (typeof option === "string" || typeof option === "number") {
        return { value: option, label: String(option) };
      } else {
        return option;
      }
    });
  });

  let initialized = false;
  $effect(() => {
    const first = formatted_options.find((option) => !option.disabled);

    if (!initialized && first) {
      initialized = true;
      untrack(() => {
        if (
          value === undefined ||
          (value === "" &&
            defaultValue === undefined &&
            !formatted_options.some((option) => option.value === ""))
        ) {
          value = defaultValue ?? first.value;
        }
      });
    }
  });

  let error_id = $derived(ctx.error && showErrorLabel ? `${ctx.id}-error` : undefined);

  function syncCheckedState(fieldset: HTMLFieldSetElement) {
    for (const input of Array.from(fieldset.querySelectorAll("input"))) {
      const input_value = (input as HTMLInputElement & { __value?: unknown }).__value;

      input.checked = Object.is(value, input_value);
    }
  }

  function syncFormReset(fieldset: HTMLFieldSetElement) {
    return attachFormReset(
      fieldset,
      () => value,
      () => (value = defaultValue),
      () => syncCheckedState(fieldset)
    );
  }
</script>

<fieldset
  form={props.form}
  class="relative flex flex-col"
  role="radiogroup"
  disabled={ctx.disabled}
  aria-invalid={ctx.error ? "true" : undefined}
  aria-describedby={error_id}
  bind:this={element}
  {@attach syncFormReset}
>
  {#if label && formatted_options.length}
    <legend class="mb-2 text-sm font-medium text-gray-1000">{label}</legend>
  {/if}

  {#each formatted_options as option, index}
    <div class="tg-touch-choice space-x-2 flex flex-row items-center">
      <div>
        <span
          class={[
            FOCUS_FRAME_CLASS,
            ctx.error ? "has-focus-visible:ring-red-500" : "has-focus-visible:ring-primary"
          ]}
        >
          <input
            type="radio"
            id={`${ctx.id}-${index}`}
            name={ctx.id}
            disabled={ctx.disabled || option.disabled}
            value={option.value}
            defaultChecked={Object.is(defaultValue, option.value)}
            checked={Object.is(value, option.value)}
            class={merge(
              "h-4 w-4 rounded-full border-gray-400 bg-transparent text-primary focus:ring-0 focus:ring-offset-0 focus-visible:outline-hidden",
              classes
            )}
            class:cursor-not-allowed={option.disabled || ctx.disabled}
            aria-describedby={error_id}
            class:text-red-800={ctx.error}
            class:ring-red-800={ctx.error}
            {...props}
            onchange={(event) => {
              if (event.currentTarget.checked) value = option.value;

              props.onchange?.(event);
            }}
          />
        </span>
      </div>
      <div>
        <label for={`${ctx.id}-${index}`} class="text-sm text-gray-1000">{option.label}</label>
      </div>
    </div>
  {/each}

  <GroupError id={`${ctx.id}-error`} bind:error {showErrorLabel} />
</fieldset>
