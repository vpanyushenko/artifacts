<script lang="ts">
  import { untrack } from "svelte";
  import { app } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { getFieldErrorDescriptionId, initFieldContext } from "./context.svelte.js";
  import FieldErrorLine from "./FieldErrorLine.svelte";
  import { attachFormReset } from "./form-reset.js";
  import type { SwitchInputProps } from "./types.d.ts";

  const generated_id = $props.id();

  let {
    id = `switch-${generated_id}`,
    value = $bindable(),
    submissionValue = undefined,
    name = undefined,
    defaultChecked = undefined,
    checked = $bindable(),
    error = $bindable(""),
    isDisabled = $bindable(false),
    isLoading = $bindable(false),
    isFocused = $bindable(false),
    class: classes = "",
    size = "medium",
    children,
    onchange = undefined,
    ...props
  }: SwitchInputProps = $props();

  let is_small = $derived(size === "small");

  let element: HTMLDivElement | undefined;
  const initial_id = untrack(() => id);
  let value_mode: "boolean" | "token" = "boolean";
  let token: string | number | null | undefined;
  let previous_value: string | number | boolean | null | undefined;
  let previous_checked: boolean | undefined;

  function rememberValue(next: string | number | boolean | null | undefined) {
    if (typeof next === "boolean") value_mode = "boolean";
    else if (next !== undefined) {
      value_mode = "token";

      if (next !== null) token = next;
    }
  }

  function setChecked(next: boolean) {
    if (!Object.is(value, previous_value)) rememberValue(value);

    let next_value: string | number | boolean | null = null;

    if (value_mode === "boolean") next_value = next;
    else if (next) next_value = token ?? null;

    checked = next;
    value = next_value;
    previous_value = value;
    previous_checked = checked;
  }

  function setValue(next: string | number | boolean | null | undefined) {
    rememberValue(next);

    if (next !== undefined) checked = typeof next === "boolean" ? next : next !== null;
  }

  untrack(() => {
    if (typeof value !== "boolean" && value !== undefined) {
      value_mode = "token";

      if (value !== null) token = value;
    }

    if (checked === undefined) {
      if (value_mode === "boolean") {
        checked = typeof value === "boolean" ? value : (defaultChecked ?? false);
      } else if (value_mode === "token") checked = value !== null;
    } else if ((value_mode === "boolean" && value) || (value_mode === "token" && value !== null)) {
      checked = true;
    }

    setChecked(Boolean(checked));
    previous_value = value;
    previous_checked = checked;
  });

  // On its own, with no Label, the control joins the Form it sits in itself.
  const ctx = initFieldContext(() => (error = ""), {
    id: initial_id,
    error,
    value,
    disabled: isDisabled,
    loading: isLoading,
    placeholder: ""
  });

  untrack(() => {
    ctx.id = ctx.id !== "elmt-" ? ctx.id : initial_id;
    ctx.loading = isLoading || app.loading.includes(ctx.id);
    ctx.disabled = isDisabled || ctx.loading;
    ctx.error = ctx.error || error;
    ctx.value = value;
  });

  $effect(() => {
    if (isFocused && element) element.querySelector("input")?.focus();
  });

  let is_loading = $derived(isLoading || app.loading.includes(ctx.id));
  let is_disabled = $derived(isDisabled || is_loading);

  function syncFormReset(input: HTMLInputElement) {
    return attachFormReset(
      input,
      () => [value, checked],
      () => setChecked(defaultChecked ?? false),
      () => (input.checked = Boolean(checked))
    );
  }

  $effect.pre(() => {
    const next_checked = checked;
    const value_changed = !Object.is(value, previous_value);
    const checked_changed = checked !== previous_checked && typeof checked === "boolean";

    if (value_changed) setValue(value);
    if (checked_changed && typeof next_checked === "boolean") setChecked(next_checked);

    previous_value = value;
    previous_checked = checked;
    ctx.error = error;
    ctx.value = value;
    ctx.loading = is_loading;
    ctx.disabled = is_disabled;
  });
</script>

<FieldErrorLine class="w-fit">
  <div
    bind:this={element}
    class:cursor-not-allowed={ctx.disabled}
    class:cursor-pointer={!ctx.disabled}
    class={merge(
      `${checked ? "bg-primary" : "bg-gray-400"}`,
      // A small track takes a small button's 24px of height in a row, 4px above and below it, so a
      // small Table's rows stay 36px.
      is_small ? "my-1 h-4 w-7" : "h-6 w-11",
      "tg-touch-pass relative inline-flex shrink-0 rounded-full p-0.5 transition-colors duration-[var(--motion-duration-base)] ease-[var(--motion-ease-out)]",
      // The input that takes focus is invisible, so the track shows its keyboard focus.
      "has-focus-visible:ring-focus has-focus-visible:ring-primary has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-background-100",
      // Off, it dims as Kit's other unavailable controls do (Button, Stepper, Range, Tabs).
      is_disabled ? "opacity-50" : "",
      classes
    )}
  >
    <input
      id={ctx.id}
      type="checkbox"
      role="switch"
      value={submissionValue ?? "on"}
      name={is_disabled
        ? undefined
        : (name ?? (submissionValue !== undefined ? ctx.id : undefined))}
      {defaultChecked}
      class={[
        "tg-touch-switch absolute opacity-0",
        // A small track's press area reaches 4 px past it, as tall as a small button's.
        is_small
          ? "tg-touch-switch-small -top-1 -left-1 h-[calc(100%+0.5rem)] w-[calc(100%+0.5rem)]"
          : "inset-0 h-full w-full"
      ]}
      class:cursor-not-allowed={ctx.disabled}
      class:cursor-pointer={!ctx.disabled}
      {checked}
      aria-checked={checked}
      aria-disabled={is_disabled ? "true" : undefined}
      aria-busy={is_loading ? "true" : undefined}
      aria-invalid={ctx.error ? "true" : undefined}
      aria-describedby={getFieldErrorDescriptionId(ctx)}
      {...props}
      {@attach syncFormReset}
      onclick={(event) => {
        // An unavailable switch stays in the Tab order (aria-disabled, never the native disabled), as
        // a disabled Button does, so its tooltip says why. A click, Space, or its label's click
        // toggles nothing.
        if (is_disabled) {
          event.preventDefault();
          return;
        }

        props.onclick?.(event);
      }}
      onchange={(event) => {
        if (is_disabled) {
          event.currentTarget.checked = Boolean(checked);
          return;
        }

        setChecked(event.currentTarget.checked);
        onchange?.(event);
      }}
    />
    <span
      aria-hidden="true"
      class={[
        "pointer-events-none inline-block transform rounded-full bg-white transition duration-[var(--motion-duration-base)] ease-[var(--motion-ease-out)] motion-reduce:transition-none",
        is_small ? "h-3 w-3" : "h-5 w-5",
        checked && is_small && "translate-x-3",
        checked && !is_small && "translate-x-5",
        !checked && "translate-x-0"
      ]}
    >
      {#if is_loading}
        <svg viewBox="0 0 24 24" class="switch-loading-icon h-full w-full animate-spin" fill="none">
          <circle
            class="stroke-gray-500"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            stroke-width="4"
          />
          <path
            class="opacity-75"
            class:fill-gray-900={checked}
            class:fill-primary={!checked}
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
          />
        </svg>
      {/if}
    </span>
  </div>
</FieldErrorLine>

<style>
  /* Under reduced motion the loading icon stops turning and pulses, as Kit's Spinner does. */
  @keyframes switch-loading-pulse {
    from {
      opacity: 1;
    }
    to {
      opacity: 0.4;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .switch-loading-icon {
      animation: switch-loading-pulse 1s ease-in-out infinite alternate;
    }
  }
</style>
