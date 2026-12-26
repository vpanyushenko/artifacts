<script lang="ts">
  import { untrack } from "svelte";
  import type { Snippet } from "svelte";
  import { merge } from "../../utils/css.js";
  import { resolveTableColumnAlignClass } from "./column-align.js";
  import { getColumnAlignRegistry, getColumnIndexCounter } from "./column-context.svelte.js";
  import { resolveTableColumnWidth } from "./column-width.js";
  import { resolveTableColumnWrapClass } from "./column-wrap.js";
  import { getTableContext } from "./table-context.svelte.js";
  import type { TableColumnAlign, TableColumnWidth, TableColumnWrap } from "./types.d.ts";

  /**
   * `align` sets the column's text alignment. Declaring it on the header cell aligns the WHOLE column
   * (the matching body cells follow via the shared registry), and a header declaration wins over a
   * body-cell declaration for the same column. A legacy `class="text-right"` still works
   * (tailwind-merge last-wins) and, being an explicit per-cell class, overrides the inherited column
   * alignment; the `align` prop is the forward API. `colspan` cells opt out of the column alignment
   * entirely and use only their own `align`.
   */
  type Props = {
    children?: Snippet;
    class?: string;
    align?: TableColumnAlign;
    width?: TableColumnWidth;
    wrap?: TableColumnWrap;
    colspan?: number;
  };

  let { class: classes = "", align, width, wrap, colspan, children }: Props = $props();

  const registry = getColumnAlignRegistry();
  const counter = getColumnIndexCounter();
  const table_context = getTableContext();
  const initial_contract = untrack(() => ({
    is_span: colspan != null,
    align,
    width,
    wrap
  }));

  // A spanning cell does not belong to a single column, so it opts out of column alignment and
  // claims all the indices it covers, keeping any cells after it aligned with their columns. The
  // index is claimed once as the cell mounts, so this reads the initial `colspan` deliberately.
  const column_index = untrack(() => {
    const span = colspan != null ? Math.max(1, colspan) : 1;

    return counter ? counter.claim(span) : 0;
  });
  let is_span = $derived(colspan != null);

  // Publish the initial contract synchronously so SSR body cells, which render after this header,
  // resolve it on their first render. The browser effect reuses the same registration lifecycle for
  // reactive prop updates and removes the registration when the component unmounts.
  const unregister_initial_align =
    !registry || initial_contract.is_span || initial_contract.align === undefined
      ? undefined
      : registry.registerProperty("header", column_index, "align", initial_contract.align);
  const unregister_initial_width =
    !registry || initial_contract.is_span || initial_contract.width === undefined
      ? undefined
      : registry.registerProperty("header", column_index, "width", initial_contract.width);
  const unregister_initial_wrap =
    !registry || initial_contract.is_span || initial_contract.wrap === undefined
      ? undefined
      : registry.registerProperty("header", column_index, "wrap", initial_contract.wrap);

  $effect(() => {
    const current_is_span = is_span;
    const current_align = align;

    return untrack(() => {
      unregister_initial_align?.();

      if (!registry || current_is_span || current_align === undefined) return;

      return registry.registerProperty("header", column_index, "align", current_align);
    });
  });

  $effect(() => {
    const current_is_span = is_span;
    const current_width = width;

    return untrack(() => {
      unregister_initial_width?.();

      if (!registry || current_is_span || current_width === undefined) return;

      return registry.registerProperty("header", column_index, "width", current_width);
    });
  });

  $effect(() => {
    const current_is_span = is_span;
    const current_wrap = wrap;

    return untrack(() => {
      unregister_initial_wrap?.();

      if (!registry || current_is_span || current_wrap === undefined) return;

      return registry.registerProperty("header", column_index, "wrap", current_wrap);
    });
  });

  let resolved_align = $derived(
    !registry || is_span ? undefined : registry.resolveAlign(column_index)
  );
  let effective_align = $derived(resolved_align ?? align);
  let column_align_class = $derived(resolveTableColumnAlignClass(effective_align));
  let effective_width = $derived(
    (!registry || is_span ? undefined : registry.resolveWidth(column_index)) ?? width ?? "auto"
  );
  let effective_wrap = $derived(
    (!registry || is_span ? undefined : registry.resolveWrap(column_index)) ?? wrap ?? false
  );
  let column_width = $derived(resolveTableColumnWidth(effective_width));
  let column_wrap_class = $derived(resolveTableColumnWrapClass(effective_wrap));
</script>

<th
  {colspan}
  style:width={column_width}
  class={merge(
    `px-2 text-left text-sm text-gray-1000 ${column_wrap_class} ${column_align_class}`,
    // As a body cell's: the container's sides, and a pl-/pr- class of its own wins.
    classes.split(" ").find((c) => c.startsWith("pl-"))
      ? ""
      : "[&:first-child]:pl-[var(--tg-padding-left,1rem)]",
    classes.split(" ").find((c) => c.startsWith("pr-"))
      ? ""
      : "[&:last-child]:pr-[var(--tg-padding-right,1rem)]",
    table_context?.size === "small" ? "h-9 py-1.5" : "h-11 py-2",
    effective_width === "fill" ? "w-full" : "",
    classes
  )}
>
  {@render children?.()}
</th>
