<script lang="ts">
  import { tick } from "svelte";
  import type { Snippet } from "svelte";
  import type { DOMAttributes, HTMLFormAttributes } from "svelte/elements";
  import { app, hideDropdown } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { initFormFieldErrors } from "./field-errors.js";
  import { focusFirstFieldError } from "./focus-field-error.js";

  const generated_id = $props.id();

  type Props = {
    id?: string;
    hideDropdownOnSubmit?: boolean;
    allowSubmitInDropdown?: boolean;
    class?: string;
    children?: Snippet;
  } & DOMAttributes<HTMLFormElement> &
    HTMLFormAttributes;

  let {
    hideDropdownOnSubmit = true,
    allowSubmitInDropdown = true,
    id = generated_id,
    class: classes = "",
    children,
    onsubmit,
    ...props
  }: Props = $props();

  let form_element = $state<HTMLFormElement>();

  // What had focus as the last submit started, and the button that sent it. While focus stays there
  // (or nowhere, a busy Save having let it go), the first error that submit's save puts on a field
  // brings that field into view and focuses it: in a form scrolled to its end, an error on its first
  // field would land out of sight, unread. A key or a press since the submit means the person moved
  // on, so it's let go, as it is once it has acted.
  let awaiting_error: { active: Element | null; submitter: Element | null } | null = null;

  function letGoOfAwaitedError() {
    awaiting_error = null;
  }

  function bringErrorIntoView() {
    const awaited = awaiting_error;

    if (!awaited) return;

    awaiting_error = null;

    // Once every error that save put on the form shows, so the first of them takes focus.
    tick().then(() => {
      const active = document.activeElement;
      const focus_stayed =
        !active ||
        active === document.body ||
        active === awaited.active ||
        active === awaited.submitter;

      if (form_element && focus_stayed) focusFirstFieldError(form_element);
    });
  }

  // Each field joins the form, through its label or by itself when it has none, and the form clears
  // every field's error as a new submit starts:
  // what the last Save found goes at once, and the save fills in what this one finds.
  const field_errors = initFormFieldErrors(bringErrorIntoView);

  // HoldToConfirmButton marks itself so when it saves this form.
  const HOLD_SUBMIT = "data-tg-hold-submit";

  const PRESSED_BY_ENTER_SELECTOR =
    "button, a[href], summary, [role='button'], input[type='button'], input[type='submit'], input[type='reset']";

  function handleKeydown(event: KeyboardEvent) {
    if (event.key !== "Enter") return;
    // An input method composing (Japanese, Chinese) takes Enter to commit what it composed.
    if (event.isComposing || event.keyCode === 229) return;
    // An inner control prevents Enter when it owns that interaction.
    if (event.defaultPrevented) return;
    if (!form_element) return;

    if (!form_element.contains(document.activeElement)) return;
    if (document.activeElement?.tagName === "TEXTAREA") return;
    // Enter on a button or link presses it, as it does anywhere: a date field's calendar button
    // opens the calendar, and a submit button submits by its own press.
    if (document.activeElement?.matches(PRESSED_BY_ENTER_SELECTOR)) return;

    // An open dropdown inside this form owns Enter.
    if (app.dropdownId) {
      const dropdown_element = document.getElementById(app.dropdownId);

      if (dropdown_element && form_element.contains(dropdown_element)) return;
    }

    event.preventDefault();

    // A form saved by a hold (a HoldToConfirmButton given its id as `form`) saves only by that
    // hold: Enter in a field would skip the hold that guards the save.
    if (Array.from(form_element.elements).some((element) => element.hasAttribute(HOLD_SUBMIT))) {
      return;
    }

    // The form's first button marked type="submit", one in a drawer's footer linked by `form="…"`
    // included. A button with no type of its own (a link-like action that cancels its own click)
    // is left out, as before, so it never stands in for the form's Save.
    const submit_button = Array.from(form_element.elements).find(
      (element): element is HTMLButtonElement =>
        element instanceof HTMLButtonElement && element.getAttribute("type") === "submit"
    );

    // An off submit button (aria-disabled, so it keeps focus and its reason) submits nothing, as a
    // natively disabled one stops a browser's own Enter: requestSubmit would pass its guard.
    if (submit_button?.getAttribute("aria-disabled") === "true") return;

    form_element.requestSubmit(submit_button);
  }
</script>

<svelte:window
  onsubmit={() => {
    if (hideDropdownOnSubmit) hideDropdown();
  }}
  onkeydown={handleKeydown}
  onkeydowncapture={letGoOfAwaitedError}
  onpointerdowncapture={letGoOfAwaitedError}
/>

<form
  {id}
  bind:this={form_element}
  data-tg-form
  class={merge("space-y-6 w-full transition-all duration-200 ease-in-out", classes)}
  {...props}
  onsubmit={(event) => {
    event.preventDefault();
    event.stopPropagation();

    if (app.dropdownId && !allowSubmitInDropdown) return;

    awaiting_error = { active: document.activeElement, submitter: event.submitter };
    field_errors.clearErrors();

    if (onsubmit) {
      onsubmit(event);
    }
  }}
>
  {@render children?.()}
</form>
