<script lang="ts">
  import { untrack } from "svelte";
  import type { Snippet } from "svelte";
  import { isComposingKey } from "../../utils/composing.js";
  import { merge } from "../../utils/css.js";
  import { getFormFieldErrors } from "../form/field-errors.js";
  import { FIELD_ERROR_FOCUS_EVENT } from "../form/focus-field-error.js";
  import TooltipPopover from "../tooltip/Popover.svelte";
  import TooltipWrapper from "../tooltip/Root.svelte";
  import { getContext, getFieldErrorId } from "./context.svelte.js";

  /**
   * A control, and its field's error words when nothing else shows them. A labelled field's error
   * takes its label's place (Label.svelte), and one with a caption takes the caption's place
   * (Caption.svelte). A field with neither shows its words in a tooltip above its end, so nothing
   * around it moves: the save that puts the error on it opens them as it focuses the field; Escape,
   * leaving the field or a press elsewhere puts them away, and the error icon in the field brings
   * them back, on a press or while the pointer rests on it. Typing the fix clears the error, so the
   * field looks as it did before the save. Focus from anywhere else opens nothing. The control names
   * the words as its description whatever shows.
   *
   * Whatever shows the words, an error on the field tells the Form it sits in, which brings the first
   * field a save's error lands on into view.
   */
  type Props = {
    /** The wrapper's width while the error shows. */
    class?: string;
    /** The control draws an error icon at its end, which opens the words. */
    errorIcon?: boolean;
    children: Snippet;
  };

  let { class: classes = "w-full", errorIcon = false, children }: Props = $props();

  // The field's context, which its control made or took from its Label: read here as Label and
  // Caption read it, since this line writes the field's error_id on it.
  const ctx: {
    id: string;
    error: string;
    error_line?: "label" | "caption" | "control" | "none";
    error_id?: string;
    clear_error?: () => void;
  } = getContext();

  const form_field_errors = getFormFieldErrors();

  // A field whose context no Label has spoken for (a control on its own, or in an Input with no
  // label or caption) shows its error here.
  const shows_error_here = $derived((ctx.error_line ?? "control") === "control");
  const error_id = $derived(getFieldErrorId(ctx.id));
  const has_words = $derived(shows_error_here && Boolean(ctx.error));

  let wrapper: HTMLDivElement | undefined = $state();
  let is_open = $state(false);

  $effect.pre(() => {
    if (shows_error_here) ctx.error_id = error_id;
  });

  $effect(() => {
    if (ctx.error) untrack(() => form_field_errors?.reportError());
  });

  $effect(() => {
    if (!has_words) is_open = false;
  });

  // The save that put the error here brought focus to the field (focusFirstFieldError).
  $effect(() => {
    if (!wrapper) return;

    const open = () => {
      if (has_words) is_open = true;
    };

    wrapper.addEventListener(FIELD_ERROR_FOCUS_EVENT, open);

    return () => wrapper?.removeEventListener(FIELD_ERROR_FOCUS_EVENT, open);
  });

  // A press anywhere else puts the words away, as it does any tooltip.
  $effect(() => {
    if (!is_open) return;

    const close = (event: PointerEvent) => {
      if (!(event.target instanceof Node) || !wrapper?.contains(event.target)) is_open = false;
    };

    window.addEventListener("pointerdown", close, true);

    return () => window.removeEventListener("pointerdown", close, true);
  });
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  bind:this={wrapper}
  class={has_words ? merge("relative min-w-0", classes) : "contents"}
  oninput={() => {
    // Typing the fix answers the save: the words go and the field looks as it did before it.
    if (!has_words) return;

    is_open = false;
    ctx.clear_error?.();
  }}
  onkeydown={(event) => {
    if (event.key === "Escape" && !isComposingKey(event)) is_open = false;
  }}
  onfocusout={(event) => {
    if (!(event.relatedTarget instanceof Node) || !wrapper?.contains(event.relatedTarget)) {
      is_open = false;
    }
  }}
>
  {@render children()}
  {#if has_words}
    <span id={error_id} hidden>{ctx.error}</span>
    <!-- The tooltip sits over the control's error icon, or its top end where it draws none. -->
    <div
      class={errorIcon
        ? "absolute inset-y-0 right-0 w-10"
        : "pointer-events-none absolute top-0 right-0 h-0 w-10"}
    >
      <TooltipWrapper isOpen={is_open} warmUp={errorIcon} fill class="h-full">
        {#if errorIcon}
          <button
            type="button"
            tabindex="-1"
            aria-label="Show the error"
            class="block h-full w-full cursor-pointer rounded-md"
            onmousedown={(event) => event.preventDefault()}
            onclick={() => (is_open = !is_open)}
          ></button>
        {/if}
        <TooltipPopover><p>{ctx.error}</p></TooltipPopover>
      </TooltipWrapper>
    </div>
  {/if}
</div>
