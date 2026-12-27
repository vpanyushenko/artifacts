<script lang="ts">
  import { untrack } from "svelte";
  import type { Snippet } from "svelte";
  import type { HTMLTdAttributes } from "svelte/elements";
  import { merge } from "../../utils/css.js";
  import { createShortcutHint } from "../shortcuts/shortcut-hint.svelte.js";
  import { initContext } from "../tooltip/context.svelte.js";
  import { TooltipPopover } from "../tooltip/index.js";
  import { resolveTableColumnAlignClass } from "./column-align.js";
  import { getColumnAlignRegistry, getColumnIndexCounter } from "./column-context.svelte.js";
  import { resolveTableColumnWidth } from "./column-width.js";
  import { resolveTableColumnWrapClass } from "./column-wrap.js";
  import { getFooterContext } from "./footer-context.svelte.js";
  import { getRowContext } from "./row-context.svelte.js";
  import { getTableContext } from "./table-context.svelte.js";
  import type { TableColumnAlign, TableColumnWidth, TableColumnWrap } from "./types.d.ts";

  const generated_id = $props.id();

  type Props = {
    children?: Snippet;
    class?: string;
    href?: string | null;
    tooltip?: string | Snippet;
    /** Default is `"top"` */
    tooltipPlacement?: "top" | "bottom" | "left" | "right";
    align?: TableColumnAlign;
    width?: TableColumnWidth;
    wrap?: TableColumnWrap;
    truncate?: boolean;
    revealOnRowHover?: boolean;
    colspan?: number;
  } & Omit<HTMLTdAttributes, "align" | "colspan">;

  let {
    class: classes = "",
    href,
    children,
    tooltip,
    tooltipPlacement = "top",
    align,
    width,
    wrap,
    truncate = false,
    revealOnRowHover = false,
    colspan,
    ...props
  }: Props = $props();

  const footer_context = getFooterContext();
  const row_context = getRowContext();
  const table_context = getTableContext();
  const registry = getColumnAlignRegistry();
  const counter = getColumnIndexCounter();
  const initial_contract = untrack(() => ({
    opt_out: colspan != null || Boolean(footer_context?.id),
    align,
    width,
    wrap
  }));

  // Claim the initial colspan once so later cells keep stable column indices.
  const column_index = untrack(() => {
    const span = colspan != null ? Math.max(1, colspan) : 1;

    return counter ? counter.claim(span) : 0;
  });
  let is_footer = $derived(Boolean(footer_context?.id));
  let opt_out = $derived(colspan != null || is_footer);

  // Synchronous registration makes body-owned contracts available to later SSR rows.
  const unregister_initial_align =
    !registry || initial_contract.opt_out || initial_contract.align === undefined
      ? undefined
      : registry.registerProperty("cell", column_index, "align", initial_contract.align);
  const unregister_initial_width =
    !registry || initial_contract.opt_out || initial_contract.width === undefined
      ? undefined
      : registry.registerProperty("cell", column_index, "width", initial_contract.width);
  const unregister_initial_wrap =
    !registry || initial_contract.opt_out || initial_contract.wrap === undefined
      ? undefined
      : registry.registerProperty("cell", column_index, "wrap", initial_contract.wrap);

  $effect(() => {
    const current_opt_out = opt_out;
    const current_align = align;

    return untrack(() => {
      unregister_initial_align?.();

      if (!registry || current_opt_out || current_align === undefined) return;

      return registry.registerProperty("cell", column_index, "align", current_align);
    });
  });

  $effect(() => {
    const current_opt_out = opt_out;
    const current_width = width;

    return untrack(() => {
      unregister_initial_width?.();

      if (!registry || current_opt_out || current_width === undefined) return;

      return registry.registerProperty("cell", column_index, "width", current_width);
    });
  });

  $effect(() => {
    const current_opt_out = opt_out;
    const current_wrap = wrap;

    return untrack(() => {
      unregister_initial_wrap?.();

      if (!registry || current_opt_out || current_wrap === undefined) return;

      return registry.registerProperty("cell", column_index, "wrap", current_wrap);
    });
  });

  let effective_href = $derived(href === null ? null : (href ?? row_context?.href ?? null));

  // The td's id names the row when this is its first cell; the row's first cell with a link holds
  // its one tab stop, so Tab goes row to row and the other cells' links stay mouse targets.
  const cell_id = untrack(() => props.id) ?? `${generated_id}-cell`;
  const release_first_cell = row_context?.claimFirstCell(column_index, cell_id);
  let release_link = untrack(() =>
    effective_href ? row_context?.claimLink(column_index) : undefined
  );

  $effect(() => {
    const has_link = Boolean(effective_href);

    untrack(() => {
      release_link?.();
      release_link = has_link ? row_context?.claimLink(column_index) : undefined;
    });
  });

  $effect(() => () => {
    release_link?.();
    release_first_cell?.();
  });

  let is_row_stop = $derived(row_context?.stop_index === column_index);
  let row_label = $derived(row_context?.label);

  let resolved_align = $derived(
    !registry || opt_out ? undefined : registry.resolveAlign(column_index)
  );
  let effective_align = $derived(resolved_align ?? align);
  let column_align_class = $derived(resolveTableColumnAlignClass(effective_align));
  let effective_width = $derived(
    (!registry || opt_out ? undefined : registry.resolveWidth(column_index)) ?? width ?? "auto"
  );
  let effective_wrap = $derived(
    (!registry || opt_out ? undefined : registry.resolveWrap(column_index)) ?? wrap ?? false
  );
  let column_width = $derived(resolveTableColumnWidth(effective_width));
  let column_wrap_class = $derived(resolveTableColumnWrapClass(effective_wrap));

  // The navigation anchor drives hover; the content wrapper anchors the popover.
  const tooltip_id = `${generated_id}-tooltip`;
  let row_link: HTMLAnchorElement | undefined = $state();

  // A tooltip in the cell (a drain's icon by a name) takes the pointer, so it can show over the row's
  // link; a click on it still opens the row, with the keys held for a new tab.
  function openRowFromTooltip(event: MouseEvent) {
    if (!(event.target instanceof Element) || !row_link) return;
    if (!event.target.closest("[data-tg-tooltip-wrapper]")) return;
    if (event.target.closest("a, button, input, label, select, textarea")) return;

    row_link.dispatchEvent(
      new MouseEvent("click", {
        bubbles: true,
        cancelable: true,
        metaKey: event.metaKey,
        ctrlKey: event.ctrlKey,
        shiftKey: event.shiftKey,
        altKey: event.altKey
      })
    );
  }
  let show_tooltip = $derived(Boolean(tooltip) && Boolean(effective_href));
  const tooltip_ctx = initContext({
    root_id: tooltip_id,
    placement: untrack(() => tooltipPlacement),
    has_tooltip: untrack(() => show_tooltip)
  });

  // A chip in a cell without a tooltip names its own cut-off label.
  $effect.pre(() => {
    tooltip_ctx.placement = tooltipPlacement;
    tooltip_ctx.has_tooltip = show_tooltip;
  });
  // The row link's tooltip warms up as every Kit tooltip does: a wait on the first, then at once
  // while the pointer moves between controls. A press hides it; touch never shows it.
  const tooltip_hint = createShortcutHint();

  $effect(() => {
    tooltip_ctx.is_showing = show_tooltip && tooltip_hint.is_visible;
  });
</script>

<td
  data-tg-reveal-on-row-hover={revealOnRowHover ? "" : undefined}
  {colspan}
  style:width={column_width}
  class={merge(
    `align-center bg-transparent px-2 text-sm text-gray-1000 ${column_wrap_class} ${column_align_class}`,
    // An inline control (a switch) sits on the text's baseline, which adds the room under it to the
    // row; held to the line's top, a small control is the whole of a small row's 24px line.
    table_context?.size === "small" ? "py-1.5 [&>*]:align-top" : "py-3",
    "tg-touch-cell",
    effective_width === "fill" ? "w-full" : "",
    truncate ? "max-w-0" : "",
    effective_href ? "relative" : "",
    footer_context?.id ? "sm:rounded-b-lg" : "",
    classes.split(" ").find((c) => c.startsWith("pl-"))
      ? ""
      : "[&:first-child]:pl-[var(--tg-padding-left,1rem)]",
    classes.split(" ").find((c) => c.startsWith("pr-"))
      ? ""
      : "[&:last-child]:pr-[var(--tg-padding-right,1rem)]",
    classes
  )}
  {...props}
  id={cell_id}
>
  {#if effective_href}
    <!-- The row's light shows its focus, as a menu's highlight does, so the link draws no ring.
         The row is one link to a screen reader: the others are only the pointer's way in. -->
    <a
      bind:this={row_link}
      href={effective_href}
      data-sveltekit-preload-data="hover"
      data-tg-row-link
      data-tg-row-stop={is_row_stop ? "" : undefined}
      class="absolute inset-0 cursor-pointer outline-hidden"
      aria-label={is_row_stop ? row_label : undefined}
      aria-labelledby={is_row_stop && !row_label ? row_context?.first_cell_id : undefined}
      aria-hidden={is_row_stop ? undefined : "true"}
      tabindex={is_row_stop ? 0 : -1}
      {@attach show_tooltip ? tooltip_hint.attach : undefined}
    ></a>
    {#if show_tooltip}
      <TooltipPopover>
        {#if typeof tooltip === "string"}
          <p>{tooltip}</p>
        {:else if tooltip}
          {@render tooltip()}
        {/if}
      </TooltipPopover>
    {/if}
    <!-- With a tooltip, the content is only as wide as itself, so the tooltip sits over the value
    rather than the middle of a wide cell; the cell's text-align still places it. -->
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div
      id={tooltip_id}
      class={merge(
        "tg-touch-pass pointer-events-none relative z-10 [&_[data-tg-tooltip-wrapper]]:pointer-events-auto [&_[data-tg-tooltip-wrapper]]:cursor-pointer [&_a]:pointer-events-auto [&_button]:pointer-events-auto [&_input]:pointer-events-auto [&_label]:pointer-events-auto [&_select]:pointer-events-auto [&_textarea]:pointer-events-auto",
        show_tooltip ? "inline-block max-w-full align-middle" : ""
      )}
      onclick={openRowFromTooltip}
    >
      {@render children?.()}
    </div>
  {:else}
    {@render children?.()}
  {/if}
</td>

<style>
  @media (hover: hover) and (pointer: fine) {
    :global(tr:not(:hover):not(:focus-within)) > td[data-tg-reveal-on-row-hover] {
      opacity: 0;
    }

    :global(tr:not(:hover):not(:focus-within)) > td[data-tg-reveal-on-row-hover] :global(*) {
      pointer-events: none !important;
    }
  }
</style>
