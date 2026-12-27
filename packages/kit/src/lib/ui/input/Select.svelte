<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { IconChevronUpDown, Spinner } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { getContext, getFieldErrorDescriptionId, initFieldContext } from "./context.svelte.js";
  import FieldErrorLine from "./FieldErrorLine.svelte";
  import { attachFormReset } from "./form-reset.js";
  import type { OptionObject, SelectProps } from "./types.d.ts";

  const generated_id = $props.id();
  const CONTROL_HEIGHTS = {
    small: "h-6",
    medium: "h-9",
    large: "h-12 rounded-lg",
    xlarge: "h-14 rounded-xl text-lg sm:text-lg sm:leading-7"
  };
  const CONTROL_PADDINGS = {
    small: "py-0 pl-2 pr-7",
    medium: "py-1.5 pl-3 pr-9",
    large: "py-1.5 pl-3 pr-9",
    xlarge: "py-3.5 pl-4 pr-11"
  };
  const LEADING_HEIGHTS = { small: "h-6", medium: "h-9", large: "h-12", xlarge: "h-14" };
  const LEADING_LEFTS = { small: "left-2", medium: "left-3", large: "left-3", xlarge: "left-4" };
  // How far the spinner or error mark sits in from the end.
  const END_INSETS = { small: "pr-2", medium: "pr-3", large: "pr-3", xlarge: "pr-4" };
  // Where the closed select's leading content starts, and the gap before the label.
  const LEADING_INSETS = { small: "0.5rem", medium: "0.75rem", large: "0.75rem", xlarge: "1rem" };
  const LEADING_GAPS = { small: "0.375rem", medium: "0.5rem", large: "0.5rem", xlarge: "0.5rem" };
  const MODIFIER_KEYS = ["Alt", "Control", "Meta", "Shift"];

  let {
    id = `select-${generated_id}`,
    type = "select",
    controlSize = "medium",
    background = "default",
    defaultValue = undefined,
    value = $bindable(),
    error = $bindable(""),
    isLoading = $bindable(false),
    isFocused = $bindable(false),
    isDisabled = $bindable(false),
    class: classes = "",
    options = $bindable([]),
    reset = undefined,
    leading = undefined,
    multiple: _multiple = undefined,
    onchange = undefined,
    ...props
  }: SelectProps<string | number> = $props();

  untrack(() => {
    if (value === undefined && defaultValue !== undefined) value = defaultValue;
  });

  let element: HTMLSelectElement | undefined = $state();
  let leading_width = $state(0);
  const initial_id = untrack(() => id);
  // In a field, the field's id names the select, so its label points at it.
  const in_field = Boolean(getContext());
  // On its own, with no Label, the control joins the Form it sits in itself.
  const ctx = initFieldContext(() => (error = ""), {
    id: initial_id,
    error,
    value,
    disabled: isDisabled,
    loading: isLoading,
    placeholder: ""
  });

  ctx.loading = isLoading;
  ctx.disabled = isDisabled;
  ctx.loading = isLoading;
  ctx.error = ctx.error || error;
  ctx.id = ctx.id !== "elmt-" ? ctx.id : initial_id;

  $effect.pre(() => {
    ctx.error = error;
    ctx.value = value;
    ctx.loading = isLoading;
    ctx.disabled = isDisabled;
  });

  // On its own, its own id names it, and a caller can change that id after it mounts.
  $effect.pre(() => {
    if (!in_field) ctx.id = id;
  });

  let formatted_options = $derived.by(() => {
    const out: OptionObject<string | number>[] = [];

    for (const option of options ?? []) {
      if (typeof option === "string" || typeof option === "number") {
        out.push({ value: option, label: String(option) });
      } else {
        out.push(option);
      }
    }

    return out;
  });

  let formatted_reset = $derived.by((): OptionObject<string | number> | undefined => {
    if (reset === undefined) return undefined;
    if (typeof reset === "string" || typeof reset === "number") {
      return { value: reset, label: String(reset) };
    }

    return reset;
  });

  let is_listbox = $derived((props.size ?? 0) > 1);

  let selected_option = $derived(
    [formatted_reset, ...formatted_options].find(
      (option) => option !== undefined && Object.is(option.value, value)
    )
  );

  // The closed select's label clears whatever `leading` drew for the chosen option, measured, so a
  // dot and a pill each get their own room. An option it draws nothing for keeps the usual padding.
  let leading_padding = $derived(
    leading && !is_listbox && leading_width > 0
      ? `calc(${LEADING_INSETS[controlSize]} + ${leading_width}px + ${LEADING_GAPS[controlSize]})`
      : undefined
  );

  // An unavailable select stays in the Tab order (aria-disabled, never the native disabled), as a
  // disabled Button does, so its tooltip says why. Its list never opens and no key picks: only Tab,
  // Escape and shortcuts with ⌘ or Ctrl go on to the page. Like a disabled control, it leaves the
  // form's data.
  let is_unavailable = $derived(Boolean(ctx.disabled || ctx.loading));

  function isKeyLeftToPage(event: KeyboardEvent) {
    return event.key === "Tab" || event.key === "Escape" || event.metaKey || event.ctrlKey;
  }

  function getOptionValue(option: HTMLOptionElement) {
    const typed_option = option as HTMLOptionElement & { __value?: string | number };

    return "__value" in typed_option ? typed_option.__value : option.value;
  }

  function getDefaultValue(select: HTMLSelectElement) {
    if (defaultValue !== undefined) return defaultValue;

    const options = Array.from(select.options);
    const option =
      options.filter((item) => item.defaultSelected).pop() ??
      (select.size <= 1 ? options.find((item) => !item.disabled) : undefined);

    return option ? getOptionValue(option) : undefined;
  }

  function syncSelectedState(select: HTMLSelectElement) {
    select.selectedIndex = Array.from(select.options).findIndex((option) =>
      Object.is(getOptionValue(option), value)
    );
  }

  function syncFormReset(select: HTMLSelectElement) {
    return attachFormReset(
      select,
      () => value,
      () => (value = getDefaultValue(select)),
      () => syncSelectedState(select)
    );
  }

  // Chrome treats a select like a text field and shows its focus ring after a click too. Kit's ring
  // is for keys, so after a pointer press the select keeps its resting look until a key is pressed.
  let is_pointer_led = $state(false);

  function trackInputModality() {
    function notePointer() {
      is_pointer_led = true;
    }

    function noteKey(event: KeyboardEvent) {
      if (!MODIFIER_KEYS.includes(event.key)) is_pointer_led = false;
    }

    document.addEventListener("pointerdown", notePointer, true);
    document.addEventListener("keydown", noteKey, true);

    return () => {
      document.removeEventListener("pointerdown", notePointer, true);
      document.removeEventListener("keydown", noteKey, true);
    };
  }

  // Whether the browser has the customizable select Kit styles under @supports (appearance:
  // base-select) below: only there does the select hold the box for its value. Read once mounted,
  // so the server's markup and the first render agree.
  let is_customizable = $state(false);

  onMount(() => {
    is_customizable = CSS.supports("appearance", "base-select");
  });

  function isDivider(option: OptionObject<string | number>) {
    return [option.value, option.label].some((text) => text === "<hr>" || text === "<hr/>");
  }

  // Read from the options themselves, not the <select>: options added because another control's
  // effect wrote state (a second picker filled by the first) reach the page only once that update
  // ends, after this effect has run. The reset option is drawn enabled whatever its `disabled`
  // says, so it's a choice here as it is for a form reset.
  let choices = $derived(
    [
      formatted_reset && { ...formatted_reset, disabled: false },
      ...formatted_options.filter((option) => !isDivider(option))
    ].filter((option): option is OptionObject<string | number> => option !== undefined)
  );

  // As getDefaultValue picks for a form reset, from the options rather than the <select>.
  function getFirstChoice() {
    if (defaultValue !== undefined) return defaultValue;
    if (is_listbox) return undefined;

    return choices.find((option) => !option.disabled)?.value;
  }

  let initialized = false;
  $effect(() => {
    choices;
    props.size;

    if (!element || initialized) return;
    if (
      value !== undefined &&
      (value !== "" || defaultValue !== undefined || choices.some((option) => option.value === ""))
    ) {
      initialized = true;
      return;
    }

    const initial_value = getFirstChoice();

    if (initial_value !== undefined) {
      initialized = true;
      value = initial_value;
    }
  });
</script>

<!-- A browser without the customizable select draws its own text-only list, which never shows the
leading span. Keep the span free of text so each option still reads as its label alone. -->
{#snippet optionContent(option: OptionObject<string | number>)}
  {#if leading}<span class="tg-option-leading" aria-hidden="true">{@render leading(option)}</span
    >{/if}{option.label}{option.caption ? ` (${option.caption})` : ""}
{/snippet}
<FieldErrorLine>
  <div class={merge("relative w-full", classes)}>
    <select
      bind:this={element}
      id={ctx.id}
      name={is_unavailable ? undefined : id}
      class={merge(
        "tg-touch-tall tg-touch-text block w-full appearance-none rounded-md border-0 shadow-xs ring-1 ring-inset focus:ring-1 focus:ring-inset sm:text-sm sm:leading-6",
        is_pointer_led ? "" : "focus-visible:ring-focus focus-visible:ring-primary",
        background === "transparent" ? "bg-transparent" : "bg-gray-100",
        CONTROL_PADDINGS[controlSize],
        is_listbox ? "" : CONTROL_HEIGHTS[controlSize],
        ctx?.label || ctx?.custom_label ? "mt-2" : "mt-0",
        is_listbox ? "" : "tg-select-styled-list",
        leading && !is_listbox ? "tg-select-styled-list-leading" : ""
      )}
      style:padding-left={leading_padding}
      class:text-red-800={ctx.error}
      class:ring-red-800={ctx.error}
      class:ring-gray-300={!ctx.error}
      class:focus:ring-red-800={ctx.error}
      class:focus:ring-gray-300={!ctx.error}
      aria-disabled={is_unavailable ? "true" : undefined}
      aria-busy={ctx.loading ? "true" : undefined}
      aria-invalid={ctx.error ? "true" : undefined}
      aria-describedby={getFieldErrorDescriptionId(ctx)}
      class:text-gray-800={ctx.disabled || ctx.loading}
      class:text-gray-1000={!ctx.disabled && !ctx.loading}
      class:cursor-not-allowed={ctx.disabled || ctx.loading}
      {defaultValue}
      {value}
      {...props}
      {@attach syncFormReset}
      {@attach trackInputModality}
      onmousedown={(event) => {
        if (is_unavailable) {
          // Focus still moves here, so the tooltip shows; only the list stays shut.
          event.preventDefault();
          event.currentTarget.focus();
          return;
        }

        props.onmousedown?.(event);
      }}
      ontouchend={(event) => {
        // A tap opens a phone's picker after the touch ends: cancelled, the tap brings no click,
        // focus or picker. A touch that scrolled the page can't be cancelled and needs none.
        if (is_unavailable) {
          event.preventDefault();
          return;
        }

        props.ontouchend?.(event);
      }}
      onclick={(event) => {
        if (is_unavailable) {
          event.preventDefault();
          return;
        }

        props.onclick?.(event);
      }}
      onkeydown={(event) => {
        if (is_unavailable && !isKeyLeftToPage(event)) {
          event.preventDefault();
          return;
        }

        props.onkeydown?.(event);
      }}
      onchange={(event) => {
        // A touch screen's picker can still pick: the choice is put back.
        if (is_unavailable) {
          syncSelectedState(event.currentTarget);
          return;
        }

        const option = event.currentTarget.selectedOptions[0];

        value = option ? getOptionValue(option) : undefined;
        onchange?.(event);
      }}
    >
      <!-- Where the browser has the customizable select, the chosen value shows in a box of Kit's own
    (see the styles); a browser without it draws its own as before, with no box added. -->
      {#if is_customizable}
        <button type="button" tabindex="-1"><selectedcontent></selectedcontent></button>
      {/if}

      {#if formatted_reset}
        <option value={formatted_reset.value}>{@render optionContent(formatted_reset)}</option>
      {/if}

      <!-- Keyed by position: every divider repeats the same value. -->
      {#each formatted_options as option, index (index)}
        {#if isDivider(option)}
          <hr />
        {:else}
          <option value={option.value} disabled={option.disabled}
            >{@render optionContent(option)}</option
          >
        {/if}
      {/each}
    </select>

    {#if leading && selected_option && !is_listbox}
      <span
        bind:offsetWidth={leading_width}
        class={merge(
          "tg-touch-tall pointer-events-none absolute bottom-0 flex items-center",
          LEADING_LEFTS[controlSize],
          LEADING_HEIGHTS[controlSize]
        )}
        aria-hidden="true"
      >
        {@render leading(selected_option)}
      </span>
    {/if}

    {#if ctx.loading}
      <div
        class={merge(
          "pointer-events-none absolute inset-y-0 right-0 flex items-center",
          END_INSETS[controlSize]
        )}
      >
        <Spinner class="h-4 w-4 text-gray-1000"></Spinner>
      </div>
    {:else if ctx.error}
      <div
        class={merge(
          "pointer-events-none absolute inset-y-0 right-0 flex items-center",
          END_INSETS[controlSize]
        )}
      >
        <svg
          class={merge("text-red-800", controlSize === "small" ? "h-4 w-4" : "h-5 w-5")}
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
    {:else}
      <div
        class={merge(
          "pointer-events-none absolute inset-y-0 right-0 flex items-center",
          controlSize === "xlarge" ? "pr-3" : "pr-2"
        )}
      >
        <IconChevronUpDown class={controlSize === "small" ? "h-4 w-4" : "h-5 w-5"}
        ></IconChevronUpDown>
      </div>
    {/if}
  </div>
</FieldErrorLine>

<style>
  @reference "../../app.css";

  .tg-option-leading {
    display: none;
  }

  /* Where the browser has the customizable select, Kit styles a select's open list like its other
     dropdowns, so each option can show its leading content. A list box (`size` above one) keeps the
     browser's own rows. */
  @supports (appearance: base-select) {
    select.tg-select-styled-list,
    select.tg-select-styled-list::picker(select) {
      appearance: base-select;
    }

    /* The customizable select has a 24px minimum height; Kit's small control is shorter. */
    select.tg-select-styled-list {
      min-block-size: var(--tg-touch-height, 0);
    }

    /* The chosen value, in a box of Kit's own: the customizable select wraps its value, and Chrome
       keeps a select's overflow visible, so a value too long for the select ran on below its box.
       It stays on its one line, cut with an ellipsis, as Kit cuts other one-line values. */
    select.tg-select-styled-list selectedcontent {
      display: block;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    /* The closed select draws the leading content before its value itself. */
    select.tg-select-styled-list selectedcontent .tg-option-leading {
      display: none;
    }

    select.tg-select-styled-list::picker-icon {
      display: none;
    }

    /* A long list scrolls inside the picker, as Kit's dropdown popover does. */
    select.tg-select-styled-list::picker(select) {
      max-block-size: theme("spacing.96");
      overflow-y: auto;
      margin-block: 0.25rem;
      padding: 0.25rem;
      border: 0;
      border-radius: 0.375rem;
      background-color: theme("colors.background.100");
      box-shadow:
        0 0 0 1px theme("colors.gray-alpha.400"),
        theme("boxShadow.lg");
    }

    /* One grid for the open list, so every label starts at the same place, with the check in the
       last column. With `leading`, a first column as wide as the widest thing any option draws.
       Set only while open: the browser hides the closed list through `display`. WebKit applies it
       through `:open`, not `:popover-open`. */
    select.tg-select-styled-list:open::picker(select) {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      column-gap: 0.5rem;
    }

    select.tg-select-styled-list-leading:open::picker(select) {
      grid-template-columns: auto minmax(0, 1fr) auto;
    }

    select.tg-select-styled-list option {
      display: grid;
      grid-column: 1 / -1;
      grid-template-columns: subgrid;
      grid-auto-flow: dense;
      align-items: center;
      min-height: var(--tg-select-option-height, 2.25rem);
      padding: 0.5rem 0.75rem;
      border-radius: 0.375rem;
      font-size: 0.875rem;
      line-height: 1.25rem;
      color: theme("colors.gray.1000");
      background-color: transparent;
      cursor: pointer;
    }

    select.tg-select-styled-list option:hover,
    select.tg-select-styled-list option:focus-visible {
      background-color: theme("colors.gray.200");
      outline: none;
    }

    select.tg-select-styled-list option:disabled {
      color: theme("colors.gray.500");
      background-color: transparent;
      cursor: not-allowed;
    }

    /* The check comes first in the option; moving it to the last column keeps the row on one
       line. */
    select.tg-select-styled-list option::checkmark {
      order: 1;
      grid-column: -2 / -1;
      color: theme("colors.gray.900");
    }

    select.tg-select-styled-list hr {
      grid-column: 1 / -1;
      width: 100%;
      margin: 0.25rem 0;
      border-color: theme("colors.gray-alpha.400");
    }

    .tg-option-leading {
      display: flex;
      grid-column: 1;
      align-items: center;
    }
  }
</style>
