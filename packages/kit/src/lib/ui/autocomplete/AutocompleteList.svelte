<script lang="ts">
  import type { Snippet } from "svelte";
  import { untrack } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { merge } from "../../utils/css.js";
  import KeyboardShortcut from "../shortcuts/KeyboardShortcut.svelte";
  import { getAutocompleteContext } from "./context.svelte.js";

  type Props = {
    ariaLabel: string;
    isMultiselectable?: boolean;
    /**
     * A key the active option answers to, such as Enter, drawn at the highlight's right end so it
     * glides with it. Options keep its room clear with an invisible copy of their own.
     */
    activeHint?: string;
    children: Snippet;
    class?: string;
  } & Omit<
    HTMLAttributes<HTMLDivElement>,
    "aria-label" | "aria-multiselectable" | "children" | "class" | "id" | "role"
  >;

  let {
    ariaLabel,
    isMultiselectable = false,
    activeHint = "",
    children,
    class: classes = "",
    "data-input-modality": consumer_input_modality = undefined,
    ...props
  }: Props = $props();

  const context = getAutocompleteContext();

  let list_element: HTMLDivElement | undefined = $state();
  // One highlight for the list, as a Menu draws: it glides to the option the keys or the pointer
  // make active, and an option paints none of its own.
  let highlight_box = $state({ top: 0, height: 0 });
  let is_highlight_shown = $state(false);
  let is_highlight_gliding = $state(false);

  function registerList(element: HTMLDivElement) {
    list_element = element;
    context.setListElement(element);

    return () => {
      context.setListElement(undefined);

      if (list_element === element) list_element = undefined;
    };
  }

  function findActiveOption() {
    const option_id = context.getActiveOptionId();
    const option = option_id ? list_element?.querySelector(`[id="${option_id}"]`) : null;

    return option instanceof HTMLElement ? option : null;
  }

  // Glides from where it shows; appears in place when it was hidden.
  $effect(() => {
    void context.getActiveOptionId();

    const option = findActiveOption();

    if (!option) {
      is_highlight_shown = false;
      is_highlight_gliding = false;
      return;
    }

    is_highlight_gliding = untrack(() => is_highlight_shown);
    highlight_box = { top: option.offsetTop, height: option.offsetHeight };
    is_highlight_shown = true;
  });

  // Options arriving or leaving above the active one move it, in place.
  $effect(() => {
    if (!list_element) return;

    const observer = new ResizeObserver(() => {
      const option = findActiveOption();

      if (!option) return;

      is_highlight_gliding = false;
      highlight_box = { top: option.offsetTop, height: option.offsetHeight };
    });

    observer.observe(list_element);
    return () => observer.disconnect();
  });
</script>

<div
  {...props}
  {@attach registerList}
  id={context.getListId()}
  role="listbox"
  aria-label={ariaLabel}
  aria-multiselectable={isMultiselectable || undefined}
  data-input-modality={consumer_input_modality ?? context.getInputModality()}
  data-tg-input-modality={context.getInputModality()}
  class={merge("relative isolate flex w-full flex-col gap-0", classes)}
>
  <div
    aria-hidden="true"
    data-tg-autocomplete-highlight
    class={[
      "pointer-events-none absolute inset-x-0 top-0 -z-10 rounded-md bg-hover transition-opacity duration-[var(--motion-duration-quick)] ease-[var(--motion-ease-out)]",
      { "opacity-0": !is_highlight_shown, "is-gliding": is_highlight_gliding }
    ]}
    style:transform="translateY({highlight_box.top}px)"
    style:height="{highlight_box.height}px"
  >
    {#if activeHint}
      <!-- Inset as an option's own padding, so it sits where an option would draw it. -->
      <span
        class="absolute inset-y-0 right-3 flex items-center"
        data-tg-autocomplete-highlight-hint
      >
        <KeyboardShortcut label={activeHint} hideOnTouch={false} />
      </span>
    {/if}
  </div>
  {@render children()}
</div>

<style>
  /* Menu's glide, on the snappy curve, which lands at once under reduced motion. */
  .is-gliding {
    transition-property: opacity, transform, height;
    transition-duration:
      var(--motion-duration-quick), var(--motion-glide-duration), var(--motion-glide-duration);
    transition-timing-function:
      var(--motion-ease-out), var(--motion-spring-snappy), var(--motion-spring-snappy);
  }
</style>
