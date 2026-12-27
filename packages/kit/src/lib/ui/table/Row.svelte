<script module lang="ts">
  type RowStep = "previous" | "next" | "first" | "last" | "left" | "right";

  const ROW_KEY_STEPS: Record<string, RowStep> = {
    ArrowUp: "previous",
    ArrowDown: "next",
    Home: "first",
    End: "last",
    ArrowLeft: "left",
    ArrowRight: "right"
  };

  // What a row holds that the keys move between: its link, then its own links and buttons, in
  // order. A control with arrows of its own (a tab, a radio, a field) keeps them.
  const ROW_ITEM_SELECTOR = 'a[href]:not([tabindex="-1"]), button:not(:disabled)';
  const ARROW_OWNER_SELECTOR =
    '[role="tab"], [role="radio"], [role="menuitem"], [role="option"], [role="slider"], [role="spinbutton"], [role="combobox"]';

  function readRowStep(event: KeyboardEvent) {
    const has_modifier = event.metaKey || event.ctrlKey || event.altKey || event.shiftKey;

    return has_modifier ? undefined : ROW_KEY_STEPS[event.key];
  }

  function readRowItems(row: Element) {
    return Array.from(row.querySelectorAll<HTMLElement>(ROW_ITEM_SELECTOR)).filter(
      (item) => !item.matches(ARROW_OWNER_SELECTOR) && item.getClientRects().length > 0
    );
  }

  // A row's stop: its link, or the first control of its own when its cells have none.
  function findRowStop(row: Element) {
    return row.querySelector<HTMLElement>("a[data-tg-row-stop]") ?? readRowItems(row)[0] ?? null;
  }

  // Rows that open something, in page order, among those shown in the same layer: the page, or
  // the dialog or drawer the row sits in.
  function readOpeningRows(row: Element, scope: ParentNode) {
    const layer = row.closest("dialog, [role='dialog']");

    return Array.from(scope.querySelectorAll("tbody > tr[data-tg-row-opens]")).filter(
      (candidate) =>
        candidate.getClientRects().length > 0 &&
        candidate.closest("dialog, [role='dialog']") === layer
    );
  }

  // The row a step lands on, or null past the ends. Up and down run on from one table into the
  // next, as a list's sections do; Home and End go to the first and last of the row's own table.
  function findSteppedRow(row: Element, step: RowStep) {
    const is_in_table = step === "first" || step === "last";
    const rows = readOpeningRows(row, is_in_table ? (row.closest("table") ?? document) : document);
    const current = rows.indexOf(row);
    let next = current;

    if (step === "previous") next = current - 1;
    else if (step === "next") next = current + 1;
    else if (step === "first") next = 0;
    else next = rows.length - 1;

    const target = rows[next];

    return target && target !== row ? target : null;
  }

  /**
   * Where a key moves focus from an item of a row: left and right along the row's items, up and
   * down to the same place in the row a step away (its last item when it has fewer), Home and End
   * to its table's first and last rows. Null when the key moves nothing.
   */
  function findSteppedItem(row: Element, item: HTMLElement | null, step: RowStep) {
    const items = readRowItems(row);
    const index = item ? Math.max(0, items.indexOf(item)) : 0;

    if (step === "left" || step === "right") {
      return items[index + (step === "left" ? -1 : 1)] ?? null;
    }

    const next_row = findSteppedRow(row, step);

    if (!next_row) return null;
    if (step === "first" || step === "last") return findRowStop(next_row);

    const next_items = readRowItems(next_row);

    return next_items[Math.min(index, next_items.length - 1)] ?? findRowStop(next_row);
  }

  // The row under the pointer: with nothing focused, the arrows start from it, as a menu's start
  // from the item under the pointer, instead of scrolling the page. One listener for every row.
  let hovered_row: HTMLTableRowElement | null = null;
  let hovered_row_listener_count = 0;

  function moveFromHoveredRow(event: KeyboardEvent) {
    const step = readRowStep(event);
    const active = document.activeElement;

    if (!step || step === "left" || step === "right") return;
    if (event.defaultPrevented || !hovered_row?.isConnected) return;
    if (active && active !== document.body) return;

    event.preventDefault();

    const target = findSteppedRow(hovered_row, step) ?? hovered_row;

    findRowStop(target)?.focus();
  }

  function listenFromHoveredRow() {
    if (hovered_row_listener_count++ === 0) {
      window.addEventListener("keydown", moveFromHoveredRow);
    }

    return () => {
      if (--hovered_row_listener_count === 0) {
        window.removeEventListener("keydown", moveFromHoveredRow);
      }
    };
  }
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { SvelteSet } from "svelte/reactivity";
  import { merge } from "../../utils/css.js";
  import { getTableBodyContext } from "./body-context.svelte.js";
  import { setColumnIndexCounter } from "./column-context.svelte.js";
  import { getFooterContext } from "./footer-context.svelte.js";
  import { getHeaderContext } from "./header-context.svelte.js";
  import { setRowContext } from "./row-context.svelte.js";
  import { getTableBodyMotion } from "./row-motion.js";

  /**
   * If `href` is set, the row becomes a navigation target. Each child `TableCell` reads the row's
   * href via context and wraps its content in an `<a>` so the whole cell area is a real anchor —
   * Cmd/Ctrl+click opens a new tab, right-click "Open in new tab" works, SvelteKit preload-on-hover
   * works. The first cell's link is the row's one tab stop, named by `label` or by the first cell's
   * text. Cells can opt out by passing `href={null}` (use this for cells containing buttons / inputs
   * / their own explicit links).
   */
  type Props = {
    children?: Snippet;
    class?: string;
    isSelected?: boolean;
    href?: string;
    /** What a screen reader hears for the row's link. Default is the first cell's text. */
    label?: string;
  } & Omit<HTMLAttributes<HTMLTableRowElement>, "class" | "children">;

  let {
    isSelected = false,
    class: classes = "",
    children,
    href,
    label,
    ...props
  }: Props = $props();

  const footer_context = getFooterContext();
  const header_context = getHeaderContext();

  // A row opens something with a link or a click of its own.
  let is_opening = $derived(Boolean(href) || Boolean(props.onclick));
  const body_context = getTableBodyContext();

  // A row of a list lights under the pointer and keyboard focus: one that opens something, or
  // any row of a body that lights them all. A settings table's rows open nothing and stay unlit,
  // as does a row whose classes keep it unlit under the pointer (hover:bg-transparent).
  let is_highlighted = $derived(
    (is_opening || body_context?.highlightRows === "all") &&
      !classes.split(/\s+/).includes("hover:bg-transparent")
  );

  const link_indices = new SvelteSet<number>();
  let first_cell: { index: number; id: string } | undefined = $state();

  // Reactive getters so child cells see updates if the parent re-binds href or label.
  setRowContext({
    get href() {
      return href;
    },
    get label() {
      return label;
    },
    get is_opening() {
      return is_opening;
    },
    get stop_index() {
      return link_indices.size > 0 ? Math.min(...link_indices) : undefined;
    },
    get first_cell_id() {
      return first_cell?.id;
    },
    claimLink(column_index) {
      link_indices.add(column_index);

      return () => link_indices.delete(column_index);
    },
    claimFirstCell(column_index, cell_id) {
      if (!first_cell || column_index < first_cell.index) {
        first_cell = { index: column_index, id: cell_id };
      }

      return () => {
        if (first_cell?.id === cell_id) first_cell = undefined;
      };
    }
  });

  // This row's column counter, so its cells claim indices 0..N in document order.
  setColumnIndexCounter();

  // Joins the body's motion before the row is in the document, so the body can read where the
  // other rows stood before it arrived.
  const body_motion = getTableBodyMotion();
  let row_element: HTMLTableRowElement | undefined = $state();

  body_motion?.enterRow({
    get element() {
      return row_element;
    }
  });

  function leaveBody(node: HTMLTableRowElement) {
    return body_motion ? body_motion.leaveRow(node) : { duration: 0 };
  }

  // As a menu's arrows do: up and down move between the rows that open something, running on into
  // the next table, Home and End to the table's first and last, and left and right between a row's
  // link and its own controls; never from a field or a control with arrows of its own.
  function moveBetweenRows(event: KeyboardEvent) {
    const step = readRowStep(event);
    const target = event.target;

    if (!step || !is_opening || !row_element) return;
    if (!(target instanceof HTMLElement) || !readRowItems(row_element).includes(target)) return;

    const next_item = findSteppedItem(row_element, target, step);

    event.preventDefault();
    next_item?.focus();
  }

  $effect(() => {
    if (!is_opening) return;

    return listenFromHoveredRow();
  });

  // No pointerleave comes for a row taken out under the pointer, and holding it would hold the page
  // it was in.
  $effect(() => {
    const row = row_element;

    return () => {
      if (hovered_row === row) hovered_row = null;
    };
  });

  // One highlight, as a menu has: while a row holds keyboard focus, moving the pointer onto another
  // row, in this table or another, moves focus there, so the light follows the pointer and the arrows
  // go on from that row. A pointer at rest under rows that move never takes it.
  function followPointer(event: PointerEvent) {
    if (!is_opening || !row_element) return;
    if (event.movementX === 0 && event.movementY === 0) return;

    const active = document.activeElement;
    const active_row = active?.closest("tr[data-tg-row-opens]");

    if (!active?.matches(":focus-visible") || !active_row || active_row === row_element) return;

    findRowStop(row_element)?.focus({ preventScroll: true });
  }
</script>

<tr
  bind:this={row_element}
  out:leaveBody
  data-tg-row-opens={is_opening ? "" : undefined}
  data-tg-row-lights={header_context?.id || footer_context?.id || !is_highlighted ? undefined : ""}
  class:bg-background-200={isSelected}
  class={merge(
    "bg-transparent",
    footer_context?.id ? "sm:rounded-b-lg" : "",
    // Keyboard focus, on its link or a control in one of its cells (a switch, a button, a field
    // Tab reached), lights it as the pointer does, as a menu's highlighted item is lit; a field
    // clicked into lights nothing. A press lights it too, with the pointer elsewhere as well: a
    // touch, or a Space held on a control in it, which only that control counts as pressed.
    header_context?.id || footer_context?.id || !is_highlighted
      ? ""
      : "hover:bg-hover active:bg-hover has-[:active]:bg-hover has-keyboard-focus:bg-hover",
    // A row only answers hover, even one that opens something: a list row is no button.
    "tg-hoverable",
    classes
  )}
  {...props}
  onkeydown={(event) => {
    props.onkeydown?.(event);

    if (!event.defaultPrevented) moveBetweenRows(event);
  }}
  onpointermove={(event) => {
    props.onpointermove?.(event);
    followPointer(event);
  }}
  onpointerenter={(event) => {
    props.onpointerenter?.(event);

    if (is_opening && row_element) hovered_row = row_element;
  }}
  onpointerleave={(event) => {
    props.onpointerleave?.(event);

    if (hovered_row === row_element) hovered_row = null;
  }}
>
  {@render children?.()}
</tr>

<style>
  /* While a row holds keyboard focus, in any table, it alone is lit: the pointer resting on another
     row lights nothing until it moves, which takes the focus there from a row that opens. A list's
     row lit by a focused control in it (highlightRows="all") holds the light the same way; its
     control keeps focus, so the pointer lights no other row until focus leaves. (`:has` can't nest,
     so the test names the focus inside a row rather than a row that has it.) */
  :global(
    :root[data-keyboard]:has(:is(tr[data-tg-row-opens], tr[data-tg-row-lights]) :focus-visible)
      tbody
      > tr:hover:not(:has(:focus-visible))
  ) {
    background-color: transparent;
  }
</style>
