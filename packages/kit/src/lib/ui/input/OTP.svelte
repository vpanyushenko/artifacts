<script lang="ts">
  import { untrack } from "svelte";
  import { merge } from "../../index.js";
  import { getFieldErrorDescriptionId, initFieldContext } from "./context.svelte.js";
  import FieldErrorLine from "./FieldErrorLine.svelte";
  import type { OtpInputProps } from "./types.d.ts";

  const generated_id = $props.id();

  let {
    id = `otp-${generated_id}`,
    length = 6,
    value = $bindable(""),
    error = $bindable(""),
    isLoading: _isLoading = $bindable(false),
    isFocused = $bindable(false),
    isDisabled = $bindable(false),
    isNumeric = true,
    oncomplete = undefined,
    class: classes = "",
    ...props
  }: OtpInputProps = $props();

  // Fires once per distinct complete code, not every time the cells happen to be full. Going back to
  // correct a middle digit re-completes the value, and a naive "all cells filled" check would submit
  // again on a code the user was still editing -- spending a rate-limited attempt without a
  // deliberate action. Reset when the code stops being complete so a corrected code fires again.
  let last_completed_value: string | undefined;

  function toCells(next_value: string, next_length: number) {
    return Array.from({ length: next_length }, (_, index) => next_value?.[index] ?? "");
  }

  let inputRefs: (HTMLInputElement | null)[] = $state([]);
  let values = $state(
    toCells(
      untrack(() => value),
      untrack(() => length)
    )
  );
  let previous_value = untrack(() => value);
  let previous_length = untrack(() => length);
  let pending_internal_value: string | undefined;
  let containerRef;

  // On its own, with no Label, the control joins the Form it sits in itself.
  const ctx = initFieldContext(() => (error = ""), {
    id: untrack(() => id),
    value: untrack(() => value),
    error: untrack(() => error),
    disabled: untrack(() => isDisabled),
    loading: false,
    placeholder: ""
  });

  let group_label = $derived(ctx.label || "One-time password");

  $effect.pre(() => {
    ctx.error = error;
    ctx.value = value;
    ctx.disabled = isDisabled;
    ctx.id = ctx.id && !ctx.id.startsWith("elmt-") ? ctx.id : id;
  });

  $effect(() => {
    const next_value = value;
    const next_length = length;
    const is_internal_update =
      pending_internal_value !== undefined && next_value === pending_internal_value;

    if (next_length !== previous_length) {
      values = toCells(next_value, next_length);

      if (is_internal_update) pending_internal_value = undefined;
    } else if (is_internal_update) {
      pending_internal_value = undefined;
    } else if (next_value !== previous_value) {
      values = toCells(next_value, next_length);
    }

    previous_value = next_value;
    previous_length = next_length;
  });

  $effect(() => {
    if (isFocused && inputRefs[0]) inputRefs[0].focus();
  });

  function commitValue(next_values: string[]) {
    values = next_values;

    const next_value = next_values.join("");

    if (value !== next_value) {
      pending_internal_value = next_value;
      value = next_value;
    }

    ctx.value = next_value;

    const is_complete = next_value.length === length && !next_values.includes("");

    if (!is_complete) {
      last_completed_value = undefined;
      return;
    }

    if (last_completed_value === next_value) return;

    last_completed_value = next_value;
    oncomplete?.(next_value);
  }

  /**
   * The text the browser announced in `beforeinput` for the edit in progress. A filled cell's old
   * digit can end up on either side of what was typed or autofilled, so the announced text, not the
   * cell's resulting value, is what gets written. Null for a value set by script, which has no
   * `beforeinput` and replaces the whole cell.
   */
  let announced_insertion: string | null = null;

  /**
   * Writes digits into the cells starting at `index`. A full-length code starts at the first cell
   * wherever it landed, because platform autofill ("From Messages", "From Mail") drops the whole
   * code into the focused cell as one input event rather than a paste.
   */
  function fillFrom(index: number, digits: string) {
    const start = digits.length >= length ? 0 : index;
    const next_values = [...values];

    for (let offset = 0; offset < digits.length && start + offset < length; offset++) {
      next_values[start + offset] = digits[offset];
    }

    commitValue(next_values);

    const next_index = Math.min(start + digits.length, length - 1);

    setTimeout(() => inputRefs[next_index]?.focus(), 0);
  }

  function handleChange(index: number, e: Event & { currentTarget: HTMLInputElement }) {
    const raw = e.currentTarget.value;
    const inserted = announced_insertion ?? raw;

    announced_insertion = null;

    if (raw === "") {
      const next_values = [...values];

      next_values[index] = "";
      commitValue(next_values);

      // Handle backspace - move to previous input if value is empty
      if (index > 0) {
        setTimeout(() => inputRefs[index - 1]?.focus(), 0);
      }

      return;
    }

    const digits = inserted.replace(/\D/g, "");

    if (digits) fillFrom(index, digits);

    e.currentTarget.value = values[index];
  }

  function handlePaste(e: ClipboardEvent) {
    if (!e.clipboardData) return;

    e.preventDefault();

    if (ctx.disabled) return;

    const pasteData = e.clipboardData.getData("text");
    const digits = pasteData.replace(/\D/g, "").slice(0, length);

    if (!digits) return;

    // Fill in the inputs with pasted digits
    const next_values = toCells(digits, length);

    commitValue(next_values);

    // Focus the next empty input or the last one
    const focusIndex = Math.min(digits.length, length - 1);

    if (inputRefs[focusIndex]) {
      inputRefs[focusIndex].focus();
    }
  }

  function handleKeyDown(index: number, e: KeyboardEvent & { currentTarget: HTMLInputElement }) {
    // For backspace functionality
    if (e.key === "Backspace") {
      // If there's content in the current box, clear it and move to previous box
      if (e.currentTarget.value) {
        const next_values = [...values];

        next_values[index] = "";
        commitValue(next_values);
        e.preventDefault(); // Prevent default backspace behavior

        // After clearing, move to previous box if not in first box
        if (index > 0) {
          setTimeout(() => {
            inputRefs[index - 1]?.focus();
          }, 0);
        }
      }
      // If current box is empty and we're not in the first box, move to previous box
      else if (index > 0) {
        inputRefs[index - 1]?.focus();
      }
    }

    // Move to next input on arrow right
    if (e.key === "ArrowRight" && index < length - 1) {
      inputRefs[index + 1]?.focus();
    }

    // Move to previous input on arrow left
    if (e.key === "ArrowLeft" && index > 0) {
      inputRefs[index - 1]?.focus();
    }
  }
</script>

<FieldErrorLine>
  <div class="relative w-full" bind:this={containerRef} onpaste={(e) => handlePaste(e)} {...props}>
    <div class="flex w-full gap-2" role="group" aria-label={group_label}>
      {#each Array(length) as _, index (index)}
        <input
          bind:this={inputRefs[index]}
          id={index === 0 ? ctx.id : `${ctx.id}-${index}`}
          type="text"
          inputmode={isNumeric ? "numeric" : "text"}
          autocomplete={index === 0 ? "one-time-code" : "off"}
          name={`${ctx.id}-${index}`}
          aria-label={`${group_label} digit ${index + 1} of ${length}`}
          aria-invalid={ctx.error ? "true" : undefined}
          aria-describedby={getFieldErrorDescriptionId(ctx)}
          disabled={ctx.disabled}
          class={merge(
            "block [aspect-ratio:1] max-w-12 min-w-0 flex-1 rounded-md border-0 bg-gray-100 p-0 text-center text-lg font-medium tabular-nums shadow-xs ring-1 ring-inset placeholder:text-gray-800 focus-visible:ring-focus focus-visible:ring-primary focus-visible:ring-inset",
            ctx?.error ? "ring-red-500" : "ring-gray-400",
            ctx?.label || ctx?.custom_label ? "mt-2" : "mt-0",
            classes
          )}
          class:text-gray-800={ctx.disabled}
          class:text-gray-1000={!ctx.disabled}
          class:cursor-not-allowed={ctx.disabled}
          value={values[index]}
          onbeforeinput={(e) => {
            announced_insertion = typeof e.data === "string" ? e.data : null;
          }}
          oninput={(e) => handleChange(index, e)}
          onkeydown={(e) => handleKeyDown(index, e)}
          onfocus={(event) => {
            event.currentTarget.select();

            if (!event.isTrusted) {
              ctx.error = "";
            }

            if (props?.onfocus) {
              props.onfocus(event);
            }
          }}
        />
      {/each}
    </div>
  </div>
</FieldErrorLine>
