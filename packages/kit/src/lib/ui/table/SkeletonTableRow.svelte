<script lang="ts">
  import {
    SkeletonChip,
    SkeletonIcon,
    SkeletonSquare,
    SkeletonText,
    TableCell,
    TableRow,
    VStack
  } from "../../index.js";
  import { getColumnAlignRegistry } from "./column-context.svelte.js";
  import { setSkeletonRows } from "./row-motion.js";
  import type { TableColumnWidth } from "./types.d.ts";

  type RowType = "text" | "stacked" | "image" | "button" | "chip";

  type Props = {
    rows: number;
    cells: RowType[];
  };

  let { rows = 10, cells = ["text", "button"] }: Props = $props();

  const registry = getColumnAlignRegistry();

  setSkeletonRows();

  /**
   * Each skeleton cell mirrors its column's width so the loading rows line up with the real rows
   * and nothing shifts when data arrives. It reads the width the header published for the column
   * (the header is mounted during loading); when a column publishes no width (a flexing `auto`
   * column), text/stacked bars fill it and the narrow shapes hug their content.
   */
  function cellWidth(type: RowType, index: number): TableColumnWidth | undefined {
    const published = registry?.resolveWidth(index);

    if (published) return published;

    return type === "text" || type === "stacked" ? undefined : "content";
  }
</script>

{#each Array(rows) as _, r (r)}
  <TableRow class="hover:bg-transparent">
    {#each cells as cell, i (i)}
      {#if cell === "image"}
        <TableCell width={cellWidth(cell, i)}>
          <SkeletonSquare />
        </TableCell>
      {:else if cell === "text"}
        <TableCell width={cellWidth(cell, i)}>
          <div class="flex h-5 items-center">
            <SkeletonText />
          </div>
        </TableCell>
      {:else if cell === "stacked"}
        <TableCell width={cellWidth(cell, i)}>
          <VStack class="gap-0.5">
            <div class="flex h-5 w-full items-center"><SkeletonText /></div>
            <div class="flex h-5 w-full items-center"><SkeletonText /></div>
          </VStack>
        </TableCell>
      {:else if cell === "button"}
        <!-- Right-aligned to match real row actions (the Actions column is right-aligned by
             convention), so the skeleton doesn't jump left→right when the real button loads in. -->
        <TableCell width={cellWidth(cell, i)}>
          <div class="flex justify-end">
            <SkeletonIcon />
          </div>
        </TableCell>
      {:else if cell === "chip"}
        <TableCell width={cellWidth(cell, i)}>
          <SkeletonChip class={registry?.resolveAlign(i) === "right" ? "ml-auto" : ""} />
        </TableCell>
      {/if}
    {/each}
  </TableRow>
{/each}
