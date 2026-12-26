<script lang="ts">
  import { tick, untrack } from "svelte";
  import type { Snippet } from "svelte";
  import { merge } from "../../utils/css.js";
  import { initContext } from "./context.svelte.js";

  type Props = {
    activeId: string;
    class?: string;
    children: Snippet;
  };

  let { activeId, class: classes = "", children }: Props = $props();

  initContext({
    get activeId() {
      return activeId;
    }
  });

  const FOCUSABLE_SELECTOR =
    'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])';

  let container: HTMLDivElement | undefined = $state();
  let previous_id = untrack(() => activeId);
  let should_move_focus = false;

  // Decided before the DOM changes, while the outgoing step still holds the focus it had. Focus on
  // another part of the page is left alone.
  $effect.pre(() => {
    if (activeId === previous_id || !container) return;

    const focused = document.activeElement;

    should_move_focus = !focused || container.contains(focused) || focused.contains(container);
  });

  $effect(() => {
    const next_id = activeId;

    if (next_id === previous_id) return;

    previous_id = next_id;

    if (should_move_focus) tick().then(() => focusStep(next_id));
  });

  /**
   * Hiding a step drops the focus inside it, so focus follows into the new step: its
   * `data-autofocus` element (or the first focusable element inside it), otherwise the step
   * itself.
   */
  function focusStep(id: string) {
    const step = Array.from(container?.children ?? []).find(
      (element) => element.getAttribute("data-step") === id
    );

    if (!(step instanceof HTMLElement) || step.inert) return;

    const marked = Array.from(step.querySelectorAll("[data-autofocus]")).find(
      (element) => !element.closest("[inert]")
    );

    const target =
      marked && !marked.matches(FOCUSABLE_SELECTOR)
        ? marked.querySelector(FOCUSABLE_SELECTOR)
        : marked;

    (target instanceof HTMLElement ? target : step).focus();
  }
</script>

<div bind:this={container} class={merge("grid", classes)}>
  {@render children()}
</div>
