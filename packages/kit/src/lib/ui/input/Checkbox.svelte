<script lang="ts">
  import { untrack } from "svelte";
  import { merge } from "../../utils/css.js";
  import { getContext, initContext } from "./context.svelte.js";
  import { attachFormReset } from "./form-reset.js";
  import GroupError from "./GroupError.svelte";

  // Keyboard focus rings a frame 2px out from the box, the gap between left clear, so whatever is
  // behind shows through it. A ring set off from the box itself paints the gap, and an outline is
  // drawn in whole device pixels, 1px of --focus-ring-width's 1.5 on a 1x screen.
  const FOCUS_FRAME_CLASS =
    "tg-touch-pass -m-0.5 inline-flex rounded-md p-0.5 align-middle has-focus-visible:ring-focus";

  const generated_id = $props.id();

  let {
    id = `checkbox-${generated_id}`,
    type = "checkbox",
    defaultValue = [],
    value = $bindable(),
    options = $bindable([]),
    defaultChecked = false,
    checked = $bindable(),
    error = $bindable(""),
    label = undefined,
    showErrorLabel = true,
    isFocused = $bindable(false),
    isDisabled = $bindable(false),
    orientation = "vertical",
    class: classes = "",
    ...props
  }: any = $props();

  let element: HTMLFieldSetElement | undefined;
  const initial_id = untrack(() => id);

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

  function getDefaultValue() {
    let default_value: unknown[] = [];

    if (options.length || defaultValue.length) default_value = [...defaultValue];
    else if (defaultChecked) default_value = [ctx.id];

    return default_value;
  }

  untrack(() => {
    if (checked === undefined) checked = defaultChecked;
    if (value === undefined) {
      let initial_value: unknown[] = [];

      if (options.length || defaultValue.length) initial_value = [...defaultValue];
      else if (checked) initial_value = [ctx.id];

      value = initial_value;
    }

    ctx.value = value;
  });

  $effect(() => {
    if (isFocused && element) element.querySelector("input")?.focus();
  });

  $effect.pre(() => {
    ctx.error = error;
    ctx.value = value;
    ctx.disabled = isDisabled;
  });

  let formatted_options = $derived.by(() => {
    return options.map((option: any) => {
      if (typeof option === "string" || typeof option === "number") {
        return { value: option, label: String(option) };
      } else {
        return option;
      }
    });
  });

  let error_id = $derived(ctx.error && showErrorLabel ? `${ctx.id}-error` : undefined);

  function syncCheckedState(fieldset: HTMLFieldSetElement) {
    const inputs = fieldset.querySelectorAll("input");

    if (formatted_options.length) {
      for (const input of Array.from(inputs)) {
        const input_value = (input as HTMLInputElement & { __value?: unknown }).__value;

        input.checked = value.some((selected: unknown) => Object.is(selected, input_value));
      }
    } else if (inputs[0]) {
      inputs[0].checked = Boolean(checked);
    }
  }

  function syncFormReset(fieldset: HTMLFieldSetElement) {
    return attachFormReset(
      fieldset,
      () => [value, checked],
      () => {
        value = getDefaultValue();
        checked = defaultChecked;
      },
      () => syncCheckedState(fieldset)
    );
  }
</script>

<fieldset
  form={props.form}
  disabled={ctx.disabled}
  aria-describedby={error_id}
  class={merge(
    "tg-touch-pass relative flex",
    orientation === "vertical" ? "flex-col" : "flex-row flex-wrap items-center gap-4"
  )}
  bind:this={element}
  {@attach syncFormReset}
>
  {#if label && formatted_options.length}
    <legend
      class="text-sm font-medium text-gray-1000"
      class:mb-2={orientation === "vertical"}
      class:mr-auto={orientation === "horizontal"}>{label}</legend
    >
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
            id={`${ctx.id}-${index}`}
            type="checkbox"
            name={ctx.id}
            disabled={ctx.disabled || option.disabled}
            value={option.value}
            defaultChecked={defaultValue.includes(option.value)}
            checked={value.includes(option.value)}
            class={merge(
              "h-4 w-4 rounded-sm border-gray-500 bg-transparent text-primary focus:ring-0 focus:ring-offset-0 focus-visible:outline-hidden",
              classes
            )}
            class:cursor-not-allowed={option.disabled}
            aria-invalid={ctx.error ? "true" : "false"}
            aria-describedby={error_id}
            class:text-red-800={ctx.error}
            class:ring-red-800={ctx.error}
            {...props}
            onchange={(event) => {
              if (event.currentTarget.checked) {
                if (!value.some((selected: string | number) => Object.is(selected, option.value))) {
                  value = [...value, option.value];
                }
              } else {
                value = value.filter(
                  (selected: string | number) => !Object.is(selected, option.value)
                );
              }

              props.onchange?.(event);
            }}
          />
        </span>
      </div>
      <div>
        <label for={`${ctx.id}-${index}`} class="text-sm text-gray-1000">{option.label}</label>
      </div>
    </div>
  {:else}
    <div class="tg-touch-pass relative space-x-2 flex flex-row items-center">
      <span
        class={[
          FOCUS_FRAME_CLASS,
          ctx.error ? "has-focus-visible:ring-red-500" : "has-focus-visible:ring-primary"
        ]}
      >
        <input
          id={ctx.id}
          type="checkbox"
          name={ctx.id}
          disabled={ctx.disabled}
          class={merge(
            "h-4 w-4 rounded-sm border-gray-500 bg-transparent text-primary focus:ring-0 focus:ring-offset-0 focus-visible:outline-hidden",
            classes
          )}
          aria-invalid={ctx.error ? "true" : "false"}
          aria-describedby={error_id}
          class:text-red-800={ctx.error}
          class:ring-red-800={ctx.error}
          {defaultChecked}
          {checked}
          {...props}
          onchange={(event) => {
            checked = event.currentTarget.checked;

            if (event.currentTarget.checked) {
              value = [ctx.id];
            } else {
              value = [];
            }

            props.onchange?.(event);
          }}
        />
      </span>

      {#if label}
        <label for={ctx.id} class="tg-touch-label text-sm text-gray-1000">{label}</label>
      {/if}
    </div>
  {/each}

  <GroupError id={`${ctx.id}-error`} bind:error {showErrorLabel} />
</fieldset>
