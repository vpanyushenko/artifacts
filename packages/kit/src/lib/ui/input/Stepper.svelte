<script lang="ts">
  import { untrack } from "svelte";
  import { on } from "svelte/events";
  import { Button, RollingNumber, Spinner, Tooltip } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { readMotionTiming } from "../../utils/motion.js";
  import { getContext, getFieldErrorDescriptionId, initFieldContext } from "./context.svelte.js";
  import FieldErrorLine from "./FieldErrorLine.svelte";
  import { adjustStepperValue, canAdjustStepperValue } from "./stepper.js";
  import type { StepperInputProps } from "./types.d.ts";

  const generated_id = $props.id();
  const STEP_KEYS = ["ArrowUp", "ArrowDown", "PageUp", "PageDown"];

  let {
    id = `stepper-${generated_id}`,
    type: _type = "stepper",
    ref = $bindable(undefined),
    value = $bindable(undefined),
    error = $bindable(""),
    isLoading = $bindable(false),
    isDisabled = $bindable(false),
    isFocused = $bindable(false),
    label = undefined,
    placeholder = undefined,
    min = undefined,
    max = undefined,
    step = 1,
    units = "",
    valueLabels = undefined,
    controlSize = "medium",
    disabled = false,
    readonly = false,
    class: classes = "",
    decreaseReason = undefined,
    increaseReason = undefined,
    ...props
  }: StepperInputProps = $props();

  // A small stepper is a small Button's height, with square step buttons of its size.
  const SIZE_STYLES = {
    small: { box: "h-6", step: "h-6 min-w-6", value: "text-sm", spinner: "h-3.5 w-3.5" },
    medium: { box: "h-9", step: "h-9 min-w-9", value: "text-base sm:text-sm", spinner: "h-4 w-4" }
  };

  // Input hands every type its controlSize; a stepper has two sizes, so a larger one is medium.
  let step_size: "small" | "medium" = $derived(controlSize === "small" ? "small" : "medium");
  let size_style = $derived(SIZE_STYLES[step_size]);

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
        disabled: isDisabled || isLoading || Boolean(disabled),
        loading: isLoading
      }))
    );

  const input_is_disabled = $derived(isDisabled || isLoading || Boolean(disabled));
  const mutation_is_blocked = $derived(input_is_disabled || Boolean(readonly));

  untrack(() => {
    if (!parent_context) ctx.id = id;

    ctx.value = value;
    ctx.error = error;
    ctx.placeholder = placeholder;
    ctx.loading = isLoading;
    ctx.disabled = isDisabled || isLoading || Boolean(disabled);
  });

  $effect.pre(() => {
    if (!parent_context) ctx.id = id;

    ctx.value = value;
    ctx.error = error;
    ctx.placeholder = placeholder;
    ctx.loading = isLoading;
    ctx.disabled = input_is_disabled;
  });

  $effect(() => {
    if (isFocused && ref) ref.focus();
  });

  const accessible_label = $derived(label || ctx.label || "value");
  // The number field's own name, as its buttons have: a label drawn as a snippet names it through
  // its <label> instead, and a caller's own aria-label still wins.
  const field_label = $derived(
    ctx.custom_label && !label && !ctx.label ? undefined : accessible_label
  );
  const units_id = $derived(`${ctx.id}-units`);
  // The word a value reads as instead of its number, which screen readers hear in its place.
  const value_word = $derived(
    typeof value === "number" && Number.isFinite(value) ? valueLabels?.[value] : undefined
  );
  const described_by = $derived(
    [getFieldErrorDescriptionId(ctx) ?? "", units && value_word === undefined ? units_id : ""]
      .filter(Boolean)
      .join(" ") || undefined
  );
  const decrement_is_disabled = $derived(
    mutation_is_blocked || !canAdjustStepperValue({ value, direction: -1, min, max, step })
  );
  const increment_is_disabled = $derived(
    mutation_is_blocked || !canAdjustStepperValue({ value, direction: 1, min, max, step })
  );
  // A step button off only because the value is at its bound says so over itself. While the whole
  // stepper is off, neither does: the reason around the stepper, a Tooltip, says why for all of it.
  const decrease_reason_shown = $derived(
    !mutation_is_blocked && decrement_is_disabled ? (decreaseReason ?? "") : ""
  );
  const increase_reason_shown = $derived(
    !mutation_is_blocked && increment_is_disabled ? (increaseReason ?? "") : ""
  );

  // Every text the field can show, drawn invisibly to size it: the number is as wide as the widest
  // in the field's own font, so a narrow stepper grows instead of hiding digits under its buttons,
  // and the unit after it stays put while stepping to a bound. The words count too, so switching
  // between a word and a number never moves the field or the row around it.
  const sizing_texts = $derived([
    ...new Set([
      "0",
      ...[value, min, max]
        .filter((candidate): candidate is number => Number.isFinite(candidate))
        .map(String),
      ...(placeholder ? [placeholder] : []),
      ...Object.values(valueLabels ?? {})
    ])
  ]);

  // While the rolling digits are drawn over the field, its own text is transparent and only its
  // caret keeps the value's color.
  const value_colors = $derived.by(() => {
    if (ctx.error) return { text: "text-red-800", caret: "caret-red-800" };
    if (input_is_disabled) return { text: "text-gray-800", caret: "caret-gray-800" };

    return { text: "text-gray-1000", caret: "caret-gray-1000" };
  });

  // Typing shows the field's own text; a step from the buttons, the arrow keys or the parent
  // rolls the digits drawn over it until the field is typed in again.
  let is_typing = $state(false);
  let is_word_shown = $derived(value_word !== undefined && !is_typing && !isLoading);

  // A word and the number cross-fade, which reduced motion keeps.
  function fadeValue(node: HTMLElement) {
    const timing = readMotionTiming(node, { duration: "quick" });

    return {
      duration: timing.duration,
      easing: timing.easing,
      css: (t: number) => `opacity: ${t}`
    };
  }

  function applyStep(direction: -1 | 1) {
    if (mutation_is_blocked) return;

    const next_value = adjustStepperValue({ value, direction, min, max, step });

    if (next_value === undefined || Object.is(next_value, value)) return;

    value = next_value;

    if (ref) {
      ref.valueAsNumber = next_value;
      ref.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true }));
    }
  }

  // Any edit counts as typing (keys, paste, dictation, drop) except an arrow or page key's step,
  // which Chrome also reports as `insertText`. The listeners go through Svelte's `on`, which runs
  // them outside the reactive context as an `onblur` attribute's would: a field removed while
  // focused (its section closing) blurs during Svelte's teardown, where a raw listener's write
  // throws `state_unsafe_mutation`.
  function trackTyping(input: HTMLInputElement) {
    let is_key_step = false;

    const stop_listening = [
      on(input, "keydown", (event) => {
        // An unavailable field takes focus, so its reason reads, but no step from a key.
        if (input_is_disabled && STEP_KEYS.includes(event.key)) {
          event.preventDefault();
          return;
        }

        is_key_step = STEP_KEYS.includes(event.key);
      }),
      // No wheel listener: an unavailable field is read-only, which browsers never step from the
      // wheel, so the wheel over it scrolls the page or drawer as over any text.
      on(input, "keyup", () => {
        is_key_step = false;
      }),
      on(input, "beforeinput", (event) => {
        if (is_key_step) return;

        // A word stands for the field's number, so what is typed over it replaces the number.
        if (is_word_shown && event.inputType.startsWith("insert")) input.value = "";

        is_typing = true;
      }),
      on(input, "blur", () => {
        is_typing = false;
      })
    ];

    return () => {
      for (const stop of stop_listening) stop();
    };
  }

  // A press anywhere between the buttons, the unit included, lands in the number.
  function focusValue(event: MouseEvent) {
    if (input_is_disabled || event.target === ref) return;

    event.preventDefault();
    ref?.focus();
  }
</script>

<FieldErrorLine class="w-fit">
  <!-- The ring follows :focus-visible, so it shows in the number and for keys but not for a click on
a step button. It sits on an overlay above the step buttons: drawn on the box itself, the dividers
beside − and + cut it at the top and bottom. -->
  <div
    data-tg-stepper
    aria-busy={isLoading ? "true" : undefined}
    class={merge(
      "tg-touch-tall tg-touch-text relative isolate flex w-full min-w-min items-stretch overflow-hidden rounded-md bg-gray-100 shadow-xs ring-1 ring-gray-400 ring-inset after:pointer-events-none after:absolute after:inset-0 after:z-[2] after:rounded-[inherit] after:content-[''] has-focus-visible:after:ring-focus has-focus-visible:after:ring-primary has-focus-visible:after:ring-inset",
      size_style.box,
      label || ctx.label || ctx.custom_label ? "mt-2" : "mt-0",
      ctx.error ? "ring-red-800 has-focus-visible:after:ring-red-500" : "",
      input_is_disabled ? "opacity-50" : "",
      classes
    )}
  >
    <!-- Each step button sits in its own Tooltip, which says nothing until that button is off at its
  bound: an empty one shows nothing and never warms the page. -->
    <Tooltip label={decrease_reason_shown} class="flex shrink-0 leading-normal">
      <Button
        type="button"
        icon="minus"
        ariaLabel={`Decrease ${accessible_label}`}
        theme="ghost"
        size={step_size}
        isDisabled={decrement_is_disabled}
        class={merge(
          "shrink-0 rounded-l-md rounded-r-none border-r border-gray-300 ring-0 focus-visible:bg-hover focus-visible:ring-0",
          size_style.step
        )}
        onclick={() => applyStep(-1)}
      />
    </Tooltip>

    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class={merge(
        "relative flex flex-1 items-center justify-center gap-1 px-2.5 sm:leading-6",
        size_style.value,
        input_is_disabled ? "cursor-not-allowed" : "cursor-text"
      )}
      onmousedown={focusValue}
    >
      <!-- A word stands for the number and its unit together, centered across both. Only the swap
    between a word and a number fades: typing swaps at once, its fade local to the inner block. -->
      {#if !is_typing && !isLoading}
        {#if value_word !== undefined}
          <span
            class={merge(
              "pointer-events-none absolute inset-0 flex items-center justify-center px-2.5",
              value_colors.text
            )}
            aria-hidden="true"
            data-stepper-word
            transition:fadeValue
          >
            {value_word}
          </span>
        {/if}
      {/if}

      <span class="relative self-stretch">
        <span
          class="invisible flex h-0 flex-col overflow-hidden px-px whitespace-pre tabular-nums"
          aria-hidden="true"
        >
          {#each sizing_texts as text (text)}
            <span>{text}</span>
          {/each}
        </span>

        <!-- Before the field, so its selection covers the digits drawn here and shows its own text in the
        selection's color, as any field does. -->
        {#if isLoading}
          <span
            class="pointer-events-none absolute inset-0 flex items-center justify-center"
            aria-hidden="true"
          >
            <Spinner class={merge("text-gray-1000", size_style.spinner)} />
          </span>
        {:else if !is_typing}
          {#if value_word === undefined}
            <span
              class={merge(
                "pointer-events-none absolute inset-0 flex items-center px-px",
                units ? "justify-end" : "justify-center",
                value_colors.text
              )}
              aria-hidden="true"
              data-stepper-value
              transition:fadeValue
            >
              <RollingNumber value={value ?? ""} />
            </span>
          {/if}
        {/if}

        <input
          type="number"
          bind:this={ref}
          bind:value
          id={ctx.id}
          name={input_is_disabled ? undefined : ctx.id}
          {min}
          {max}
          {step}
          readonly={readonly || input_is_disabled}
          aria-disabled={input_is_disabled ? "true" : undefined}
          placeholder={ctx.placeholder || ""}
          aria-invalid={ctx.error ? "true" : "false"}
          aria-valuetext={value_word}
          aria-describedby={described_by}
          aria-label={field_label}
          class={merge(
            "absolute inset-0 h-full w-full min-w-0 border-0 bg-transparent px-px py-0 tabular-nums shadow-none ring-0 outline-hidden placeholder:text-gray-800 focus:ring-0",
            size_style.value,
            units ? "text-right" : "text-center",
            input_is_disabled ? "cursor-not-allowed" : "",
            is_typing ? value_colors.text : "text-transparent",
            !is_typing && !is_word_shown ? value_colors.caret : "",
            is_word_shown ? "caret-transparent" : ""
          )}
          {@attach trackTyping}
          {...props}
        />
      </span>

      {#if units}
        <span
          id={units_id}
          class={merge(
            "text-gray-900 transition-opacity duration-[var(--motion-duration-quick)]",
            is_word_shown ? "opacity-0" : ""
          )}
          data-stepper-units>{units}</span
        >
      {/if}
    </div>

    <Tooltip label={increase_reason_shown} class="flex shrink-0 leading-normal">
      <Button
        type="button"
        icon="plus"
        ariaLabel={`Increase ${accessible_label}`}
        theme="ghost"
        size={step_size}
        isDisabled={increment_is_disabled}
        class={merge(
          "shrink-0 rounded-l-none rounded-r-md border-l border-gray-300 ring-0 focus-visible:bg-hover focus-visible:ring-0",
          size_style.step
        )}
        onclick={() => applyStep(1)}
      />
    </Tooltip>
  </div>
</FieldErrorLine>
