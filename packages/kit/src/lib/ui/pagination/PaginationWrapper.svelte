<script lang="ts">
  import { onMount, untrack } from "svelte";
  import type { Snippet } from "svelte";
  import { initContext } from "./context.svelte.js";
  import type { Pagination, PaginationPageChange } from "./types.d.ts";

  type Props = {
    pagination: Pagination | null | undefined;
    depends?: `${string}:${string}`;
    limitKey?: string;
    afterKey?: string;
    beforeKey?: string;
    onpage?: PaginationPageChange;
    children?: Snippet;
  };

  let {
    pagination,
    depends = "page:load",
    limitKey = "limit",
    afterKey = "after",
    beforeKey = "before",
    onpage = undefined,
    children
  }: Props = $props();

  // Wrapper builds the shared context that buttons + label read from. When a parent swaps the
  // normalized pagination value, the effect below pushes its values into context so children
  // re-render.
  const context = initContext(
    untrack(() => ({
      limit: pagination?.limit ?? 25,
      count: pagination?.count ?? 0,
      offset: pagination?.offset ?? 0,
      total: pagination?.total ?? null,
      nextCursor: pagination?.nextCursor ?? null,
      prevCursor: pagination?.prevCursor ?? null,
      limit_key: limitKey,
      after_key: afterKey,
      before_key: beforeKey,
      depends,
      onpage
    }))
  );

  $effect(() => {
    context.limit = pagination?.limit ?? 25;
    context.count = pagination?.count ?? 0;
    context.offset = pagination?.offset ?? 0;
    context.total = pagination?.total ?? null;
    context.nextCursor = pagination?.nextCursor ?? null;
    context.prevCursor = pagination?.prevCursor ?? null;
  });

  $effect(() => {
    context.onpage = onpage;
  });

  let element: HTMLElement | undefined;

  onMount(() => {
    if (element) {
      const table = element.closest("table");
      const body = element.closest("tbody");
      const tr = element.closest("tr");
      const td = element.closest("td");
      const tfoot = element.closest("tfoot");
      const header = table?.querySelector("thead");
      let cols = 0;

      if (table) cols = table?.rows?.[0]?.cells?.length;
      if (header) cols = header.querySelectorAll("th").length;

      if (tr) tr.setAttribute("colspan", String(cols));
      if (body) body.setAttribute("colspan", String(cols));
      if (td) td.setAttribute("colspan", String(cols));
      if (tfoot) tfoot.setAttribute("colspan", String(cols));
      if (table) element?.setAttribute("colspan", String(cols));
    }
  });
</script>

<nav
  class="space-x-2 flex w-full items-center justify-between"
  aria-label="Pagination"
  bind:this={element}
>
  {@render children?.()}
</nav>
