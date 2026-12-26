<script lang="ts">
  import { onMount } from "svelte";
  import type { Snippet } from "svelte";
  import { merge } from "../../utils/css.js";
  import { getCardContext } from "./context.svelte.js";
  import type { CardContext } from "./context.svelte.js";

  type Props = {
    children?: Snippet;
    class?: string;
    tableLayout?: "auto" | "inset";
  };

  let { children, class: classes = "", tableLayout = "auto" }: Props = $props();
  let ref: HTMLDivElement | undefined;

  let context = $state<CardContext>();

  onMount(() => {
    const wrapper = ref?.closest(".data-tg-card-wrapper");

    if (wrapper) {
      context = getCardContext(wrapper.id);
      context.has_body = true;
      context.is_modal_card = classes.includes("data-tg-is-modal") ? true : false;
      context.is_drawer_card = classes.includes("data-tg-is-drawer") ? true : false;
    }
  });
</script>

<div
  bind:this={ref}
  class:tg-js-container={true}
  class={merge(
    "data-tg-card-body block grow overflow-visible py-3 md:py-4",
    // Its sides are the card's (Card's padding): 12px, 16px from md up, unless the card is tight.
    "pr-[var(--tg-padding-right,0.75rem)] pl-[var(--tg-padding-left,0.75rem)] md:pr-[var(--tg-padding-right,1rem)] md:pl-[var(--tg-padding-left,1rem)]",
    tableLayout === "auto" ? "data-tg-table-padding-auto" : "",
    context?.has_header ? "" : "sm:rounded-t-lg",
    context?.has_footer ? "" : "sm:rounded-b-lg",
    classes
  )}
>
  {@render children?.()}
</div>

<style>
  /*
   * A direct Kit Table, or a component whose root carries `data-tg-card-table` (SeriesTable), is
   * full bleed, while its content siblings retain the normal CardBody gutter. A structural wrapper
   * around a Table intentionally keeps it inset. Keeping this entirely in CSS also means conditional
   * and multiple tables have no shared lifecycle state.
   */
  .data-tg-card-body.data-tg-table-padding-auto:has(
      > :global(:is([data-tg-table-wrapper], [data-tg-card-table]))
    ) {
    --tg-card-body-gutter: 0.75rem;

    display: grid;
    grid-template-columns:
      [full-start] var(--tg-padding-left, var(--tg-card-body-gutter))
      [content-start] minmax(0, 1fr)
      [content-end] var(--tg-padding-right, var(--tg-card-body-gutter))
      [full-end];
    /* A drawer's body has a fixed height; auto rows would shrink a long table to fit it, and the
       table would scroll inside its own box instead of the drawer scrolling. */
    grid-auto-rows: max-content;
    align-content: start;
    padding-block: var(--tg-card-body-gutter);
    padding-inline: 0;
  }

  .data-tg-card-body.data-tg-table-padding-auto:has(
      > :global(:is([data-tg-table-wrapper], [data-tg-card-table]))
    )
    > :global(
      :not([data-tg-table-wrapper]):not([data-tg-card-table]):not([data-tg-card-full-bleed])
    ) {
    grid-column: content-start / content-end;
    min-width: 0;
  }

  .data-tg-card-body.data-tg-table-padding-auto:has(
      > :global(:is([data-tg-table-wrapper], [data-tg-card-table]))
    )
    > :global(:is([data-tg-table-wrapper], [data-tg-card-table], [data-tg-card-full-bleed])) {
    grid-column: full-start / full-end;
    min-width: 0;
  }

  .data-tg-card-body.data-tg-table-padding-auto:has(
      > :global(:is([data-tg-table-wrapper], [data-tg-card-table])):first-child
    ) {
    padding-top: 0;
  }

  .data-tg-card-body.data-tg-table-padding-auto:has(
      > :global(:is([data-tg-table-wrapper], [data-tg-card-table])):last-child
    ) {
    padding-bottom: 0;
  }

  .data-tg-card-body.data-tg-table-padding-auto:has(
      > :global(:is([data-tg-table-wrapper], [data-tg-card-table]))
    ):has(> :global([data-tg-drawer-spacer]):last-child) {
    padding-bottom: 0;
  }

  @media (min-width: 768px) {
    .data-tg-card-body.data-tg-table-padding-auto:has(
        > :global(:is([data-tg-table-wrapper], [data-tg-card-table]))
      ) {
      --tg-card-body-gutter: 1rem;
    }
  }
</style>
