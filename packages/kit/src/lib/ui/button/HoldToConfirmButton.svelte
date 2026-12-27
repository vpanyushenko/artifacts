<script lang="ts">
  import { onDestroy } from "svelte";
  import type { ComponentProps } from "svelte";
  import { Button, TooltipPopover, TooltipWrapper } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { getContext as getTooltipContext } from "../tooltip/context.svelte.js";

  type ButtonProps = ComponentProps<typeof Button>;

  /**
   * Hold the rendered button with a pointer, Enter, or Space for `holdTimeMs` to invoke
   * `onconfirm`. Releasing early cancels the action. The same Button remains mounted throughout
   * progress and pending states, so its footprint does not change.
   */
  type Props = {
    isConfirming?: boolean;
    isLoading?: boolean;
    isDisabled?: boolean;
    holdTimeMs?: number;
    theme?: "solid" | "soft" | "ghost" | "outline" | "error";
    onconfirm?: () => Promise<any> | any;
    onerror?: (error: unknown) => void;
    /**
     * The id of the Form this hold saves. Once the hold completes, the Form is submitted (after
     * `onconfirm`) with this button as its submitter, so `showLoading(event)` in the Form's
     * onsubmit keeps it busy until the save answers, and no second hold saves meanwhile. Enter in
     * the Form's fields saves nothing, so the hold stays the only way to save. Unless given an
     * `id`, the hold's id is `<form>-hold`, so a hold mounted again (a tab left and come back to)
     * is still busy while the save it started is on its way.
     */
    form?: string;
  } & Omit<
    ButtonProps,
    | "isLoading"
    | "isDisabled"
    | "percent"
    | "href"
    | "hrefNewPage"
    | "form"
    | "type"
    | "onclick"
    | "theme"
  >;

  let {
    isConfirming = $bindable(false),
    isLoading = $bindable(false),
    isDisabled = $bindable(false),
    holdTimeMs = 1500,
    theme = undefined,
    onconfirm = () => {},
    onerror = undefined,
    form = undefined,
    id = undefined,
    "aria-describedby": aria_describedby = undefined,
    onpointerdown = undefined,
    onpointerup = undefined,
    onpointercancel = undefined,
    onlostpointercapture = undefined,
    onkeydown = undefined,
    onkeyup = undefined,
    onblur = undefined,
    label = undefined,
    ariaLabel = undefined,
    class: classes = "",
    ...buttonProps
  }: Props = $props();

  const component_id = $props.id();
  const hold_description_id = `${component_id}-hold-description`;

  let progress = $state(0);
  let interval: ReturnType<typeof setInterval> | undefined;
  let completion_timeout: ReturnType<typeof setTimeout> | undefined;
  let hold_started_at = 0;
  let active_pointer_id: number | undefined;
  let active_pointer_target: HTMLButtonElement | undefined;
  let active_key: "Enter" | " " | undefined;
  let width_locked_button: HTMLButtonElement | undefined;
  let previous_inline_width = "";
  // The button the hold started on, which submits the Form it saves.
  let held_button: HTMLButtonElement | undefined;

  // The save marks its submitter busy by id (showLoading), so the id must outlive this mount.
  let button_id = $derived(id ?? (form ? `${form}-hold` : undefined));
  let is_button_loading = $derived(isLoading || isConfirming);
  let hold_copy = $derived(ariaLabel ?? label);
  // Icon-only variants have no visible label to signal the hold interaction, so surface the hold
  // copy as a tooltip. Labeled variants already say "Hold to ..." on their face and skip it.
  let show_hold_tooltip = $derived(!label && Boolean(hold_copy));
  // A Tooltip around the button that has something to say, such as why it is off, speaks for it:
  // the hold copy would stack a second tooltip over that one. Screen readers still hear the hold
  // copy, which names the button and describes it.
  const surrounding_tooltip = getTooltipContext();
  let hold_tooltip_label = $derived(
    surrounding_tooltip && surrounding_tooltip.popover_count > 0 ? "" : (hold_copy ?? "")
  );
  let action_aria_label = $derived(toActionAriaLabel(hold_copy));
  let resolved_describedby = $derived(
    [hold_description_id, aria_describedby].filter(Boolean).join(" ") || undefined
  );

  function toActionAriaLabel(copy: string | undefined) {
    if (!copy) return undefined;

    const action = copy.replace(/^hold to\s+/i, "");

    if (action === copy) return copy;

    return action.charAt(0).toUpperCase() + action.slice(1);
  }

  function releasePointerCapture() {
    const pointer_target = active_pointer_target;
    const pointer_id = active_pointer_id;

    active_pointer_id = undefined;
    active_pointer_target = undefined;

    if (
      pointer_target &&
      pointer_id !== undefined &&
      pointer_target.hasPointerCapture(pointer_id)
    ) {
      pointer_target.releasePointerCapture(pointer_id);
    }
  }

  function lockButtonWidth(button: HTMLButtonElement) {
    if (width_locked_button) return;

    width_locked_button = button;
    previous_inline_width = button.style.width;
    button.style.width = `${button.getBoundingClientRect().width}px`;
  }

  function unlockButtonWidth() {
    if (!width_locked_button) return;

    width_locked_button.style.width = previous_inline_width;
    width_locked_button = undefined;
    previous_inline_width = "";
  }

  function cancelHold() {
    if (interval) clearInterval(interval);

    interval = undefined;

    if (completion_timeout !== undefined) clearTimeout(completion_timeout);

    completion_timeout = undefined;
    progress = 0;
    active_key = undefined;
    releasePointerCapture();
    unlockButtonWidth();
  }

  async function completeConfirmation() {
    if (isConfirming || isLoading || isDisabled) {
      cancelHold();
      return;
    }

    if (interval) clearInterval(interval);

    interval = undefined;

    if (completion_timeout !== undefined) clearTimeout(completion_timeout);

    completion_timeout = undefined;
    progress = 0;
    releasePointerCapture();
    active_key = undefined;
    isConfirming = true;

    try {
      await onconfirm();

      // A hold that saves a Form submits it now, through the Form's own onsubmit, as its submitter:
      // the save marks it busy by the submit's event, as a Save button's own press does.
      if (form && held_button?.form) held_button.form.requestSubmit(held_button);
    } catch (error) {
      if (onerror) {
        onerror(error);
      } else {
        console.error(error);
      }
    } finally {
      isConfirming = false;
      unlockButtonWidth();
    }
  }

  function startHold(button: HTMLButtonElement) {
    if (interval || completion_timeout !== undefined || isDisabled || is_button_loading) {
      return false;
    }

    held_button = button;
    lockButtonWidth(button);
    progress = 0;
    hold_started_at = performance.now();

    if (holdTimeMs <= 0) {
      void completeConfirmation();
      return true;
    }

    interval = setInterval(() => {
      if (isDisabled || isLoading || isConfirming) {
        cancelHold();
        return;
      }

      progress = Math.min(100, ((performance.now() - hold_started_at) / holdTimeMs) * 100);

      if (progress >= 100) {
        clearInterval(interval);
        interval = undefined;
        completion_timeout = setTimeout(() => {
          completion_timeout = undefined;
          void completeConfirmation();
        }, 0);
      }
    }, 16);

    return true;
  }

  function handleClick(event: MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
  }

  function handlePointerDown(event: PointerEvent & { currentTarget: HTMLButtonElement }) {
    onpointerdown?.(event);

    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      active_pointer_id !== undefined ||
      interval ||
      completion_timeout !== undefined ||
      isDisabled ||
      is_button_loading
    ) {
      return;
    }

    active_pointer_id = event.pointerId;
    active_pointer_target = event.currentTarget;
    event.currentTarget.setPointerCapture(event.pointerId);
    startHold(event.currentTarget);
  }

  function handlePointerUp(
    event: PointerEvent & { currentTarget: EventTarget & HTMLButtonElement }
  ) {
    onpointerup?.(event);

    if (active_pointer_id === event.pointerId) cancelHold();
  }

  function handlePointerCancel(
    event: PointerEvent & { currentTarget: EventTarget & HTMLButtonElement }
  ) {
    onpointercancel?.(event);

    if (active_pointer_id === event.pointerId) cancelHold();
  }

  function handleLostPointerCapture(
    event: PointerEvent & { currentTarget: EventTarget & HTMLButtonElement }
  ) {
    onlostpointercapture?.(event);

    if (active_pointer_id === event.pointerId) cancelHold();
  }

  function handleKeyDown(event: KeyboardEvent & { currentTarget: HTMLButtonElement }) {
    onkeydown?.(event);

    if (event.defaultPrevented || (event.key !== "Enter" && event.key !== " ")) return;

    event.preventDefault();

    if (event.repeat || active_key) return;

    active_key = event.key;

    if (!startHold(event.currentTarget)) active_key = undefined;
  }

  function handleKeyUp(event: KeyboardEvent & { currentTarget: EventTarget & HTMLButtonElement }) {
    onkeyup?.(event);

    if (event.key !== "Enter" && event.key !== " ") return;

    event.preventDefault();

    if (active_key === event.key) cancelHold();
  }

  function handleBlur(event: FocusEvent & { currentTarget: EventTarget & HTMLButtonElement }) {
    onblur?.(event);

    if (!isConfirming) cancelHold();
  }

  function handleWindowKeyUp(event: KeyboardEvent) {
    if (active_key === event.key) cancelHold();
  }

  function handleWindowKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape" && (interval || completion_timeout !== undefined || active_key)) {
      cancelHold();
    }
  }

  function handleWindowPointerEnd(event: PointerEvent) {
    if (active_pointer_id === event.pointerId) cancelHold();
  }

  function handleWindowBlur() {
    if (!isConfirming) cancelHold();
  }

  onDestroy(() => {
    cancelHold();
  });
</script>

<svelte:window
  onkeydown={handleWindowKeyDown}
  onkeyup={handleWindowKeyUp}
  onpointerup={handleWindowPointerEnd}
  onpointercancel={handleWindowPointerEnd}
  onblur={handleWindowBlur}
/>

{#snippet holdControl()}
  <Button
    {...buttonProps}
    id={button_id}
    {theme}
    {label}
    ariaLabel={action_aria_label}
    class={merge(classes, "[--tg-hover-scale:1] [--tg-press-scale:1]")}
    type={form ? "submit" : "button"}
    {form}
    data-tg-hold-submit={form ? "" : undefined}
    isLoading={is_button_loading}
    {isDisabled}
    percent={progress || undefined}
    aria-describedby={resolved_describedby}
    onclick={handleClick}
    onpointerdown={handlePointerDown}
    onpointerup={handlePointerUp}
    onpointercancel={handlePointerCancel}
    onlostpointercapture={handleLostPointerCapture}
    onkeydown={handleKeyDown}
    onkeyup={handleKeyUp}
    onblur={handleBlur}
  />
{/snippet}

{#if show_hold_tooltip}
  <!-- The hold copy shows on hover but ties no description: the hold description below already
       gives it to screen readers, and it says nothing about why the button is off, so Kit's reason
       guard still warns about an off hold button with no Tooltip around it that says why. -->
  <TooltipWrapper warmUp>
    {#if hold_tooltip_label}
      <TooltipPopover>
        <p>{hold_tooltip_label}</p>
      </TooltipPopover>
    {/if}
    {@render holdControl()}
  </TooltipWrapper>
{:else}
  {@render holdControl()}
{/if}

<span id={hold_description_id} class="sr-only">
  {hold_copy ?? "Press and hold until the progress completes. Releasing early cancels the action."}
</span>
