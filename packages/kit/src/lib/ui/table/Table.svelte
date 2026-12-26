<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLTableAttributes } from "svelte/elements";
  import { merge } from "../../utils/css.js";
  import { readPaddingSides } from "../../utils/padding.js";
  import { setColumnAlignRegistry } from "./column-context.svelte.js";
  import { setTableContext } from "./table-context.svelte.js";
  import type { TableStreamBinding } from "./types.d.ts";

  const generated_id = $props.id();

  type Props = {
    id?: string;
    ref?: HTMLTableElement;
    children?: Snippet;
    class?: string;
    hideHeaderWhenEmpty?: boolean;
    stream?: TableStreamBinding;
    /**
     * Small rows are 36px with a small control in them (44px with a second line of text-xs under a
     * label), for a dense settings screen; its header is 36px too. Default is `"medium"`
     */
    size?: "small" | "medium";
    /**
     * How its first and last columns pad their outer sides, as a Card's padding: `even`, 16px;
     * `tight`, 6px on both; `tight-left` or `tight-right`, 6px on that side. Left out, the
     * container's around it, so a table in a tight Card is tight too.
     */
    padding?: "even" | "tight" | "tight-left" | "tight-right";
  } & Omit<HTMLTableAttributes, "class" | "children">;

  let {
    id = generated_id,
    ref = $bindable(),
    children,
    class: classes = "",
    hideHeaderWhenEmpty = false,
    stream,
    size = "medium",
    padding = undefined,
    ...props
  }: Props = $props();

  let padding_sides = $derived(padding ? readPaddingSides(padding) : null);

  // Header declarations take precedence over body-owned column properties.
  setColumnAlignRegistry();
  setTableContext({
    get size() {
      return size;
    }
  });

  function attachStream(element: HTMLTableElement) {
    return stream?.attach(element);
  }
</script>

<!-- A Card rounds without clipping, so the wrapper, which clips, rounds the corners it shares with
the card: directly in it, or first or last in a CardBody at the card's edge that drops its padding
around a table. The rows' backgrounds then round with the card instead of covering its corners.
It is positioned so it also clips what a cell places absolutely, such as a header's sr-only label:
past a narrow window, that would otherwise widen the page, which a phone zooms out to show.
Each section draws the line above it, as Body draws its rows'. -->
<div
  data-tg-table-wrapper
  data-tg-table-stream={stream?.direction}
  class="relative overflow-x-auto sm:[:is(.data-tg-card-wrapper,.data-tg-card-wrapper>.data-tg-table-padding-auto:first-child)>&:first-child]:rounded-t-lg sm:[:is(.data-tg-card-wrapper,.data-tg-card-wrapper>.data-tg-table-padding-auto:last-child)>&:last-child]:rounded-b-lg"
  style:--tg-stream-row-height={stream ? `${stream.rowHeight}px` : undefined}
  style:--tg-stream-visible-rows={stream?.visibleRows}
  style:--tg-padding-left={padding_sides?.left}
  style:--tg-padding-right={padding_sides?.right}
>
  <table
    {id}
    bind:this={ref}
    {@attach attachStream}
    data-tg-hide-empty-header={hideHeaderWhenEmpty ? "" : undefined}
    class={merge(
      "min-w-full table-auto bg-transparent sm:rounded-lg [&>:not([hidden]):not(:first-child)]:border-t [&>:not([hidden]):not(:first-child)]:border-b-0",
      classes
    )}
    {...props}
  >
    {@render children?.()}
  </table>
</div>

<style>
  /* :global reaches sections rendered by children; the data attribute scopes the rule. */
  table[data-tg-hide-empty-header]:not(:has(> :global(tbody > tr))) > :global(thead) {
    display: none;
  }

  [data-tg-table-stream] {
    position: relative;
    isolation: isolate;
    height: calc(
      var(--tg-stream-header-height, 44px) + var(--tg-stream-row-height) *
        var(--tg-stream-visible-rows)
    );
    overflow-y: hidden;
  }
  [data-tg-table-stream] :global(thead) {
    position: relative;
    z-index: 1;
    background: var(--background-200);
  }
  [data-tg-table-stream] :global(tbody) {
    transform: translate3d(0, var(--tg-stream-offset, 0px), 0);
  }
  [data-tg-stream-state="running"] :global(tbody),
  [data-tg-stream-state="finishing"] :global(tbody) {
    will-change: transform;
  }
  [data-tg-table-stream] :global(tbody > tr),
  [data-tg-table-stream] :global(tbody > tr > td) {
    height: var(--tg-stream-row-height);
  }
  [data-tg-table-stream] :global(th),
  [data-tg-table-stream] :global(td) {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  [data-tg-table-stream] :global(tbody > tr > td) {
    max-width: 0;
    padding-top: 0;
    padding-bottom: 0;
  }
  @media (prefers-reduced-motion: reduce) {
    [data-tg-table-stream] :global(tbody) {
      transform: none;
    }
  }
</style>
