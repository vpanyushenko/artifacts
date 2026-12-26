<script lang="ts">
  import type { Snippet } from "svelte";
  import { merge } from "../../utils/css.js";

  type Props = {
    children?: Snippet;
    class?: string;
  };

  let { children, class: classes = "" }: Props = $props();
</script>

<!-- The outer box is the size container the column rules query; a container cannot query itself,
     so the grid that changes is the element inside it. -->
<div class={merge("tg-stat-group w-full", classes)}>
  <div class="tg-stat-grid">
    {@render children?.()}
  </div>
</div>

<style>
  /* Stats per row come from the stat count (`:has`) and the group's width (`@container`): the
     fewest rows that fit compact cells of 7rem, at most four across, evened out, with one more
     row taken instead when it keeps every row the same length at full size (10.5rem cells). Each
     stat is its own container and goes compact below 10.5rem (Stat.svelte). Rem thresholds follow
     the visitor's text size; nine or more stats lay out like eight. */
  :global(.tg-stat-group) {
    container: tg-stat-group / inline-size;
  }
  :global(.tg-stat-grid) {
    --stats-per-row: 1;
    display: grid;
    grid-template-columns: repeat(var(--stats-per-row), minmax(0, 1fr));
    overflow: hidden;
  }
  /* Each stat draws its left and top divider just outside itself; overflow-hidden clips the ones
     on the outer edge, so dividers land between cells for any number of rows. */
  :global(.tg-stat-grid > *) {
    container: tg-stat / inline-size;
    box-shadow:
      -1px 0 0 0 hsla(var(--gray-200-hsla) / 1),
      0 -1px 0 0 hsla(var(--gray-200-hsla) / 1);
  }

  :global(.tg-stat-grid:has(> :nth-child(2):last-child)) {
    --stats-per-row: 2;
  }
  :global(.tg-stat-grid:has(> :nth-child(3):last-child)),
  :global(.tg-stat-grid:has(> :nth-child(5):last-child)),
  :global(.tg-stat-grid:has(> :nth-child(6):last-child)) {
    --stats-per-row: 3;
  }
  :global(.tg-stat-grid:has(> :nth-child(4):last-child)),
  :global(.tg-stat-grid:has(> :nth-child(7):last-child)),
  :global(.tg-stat-grid:has(> :nth-child(8))) {
    --stats-per-row: 4;
  }

  @container tg-stat-group (width < 42rem) {
    :global(.tg-stat-grid:has(> :nth-child(4):last-child)) {
      --stats-per-row: 2;
    }
  }
  @container tg-stat-group (width < 31.5rem) {
    :global(.tg-stat-grid:has(> :nth-child(6):last-child)) {
      --stats-per-row: 2;
    }
  }
  @container tg-stat-group (width < 28rem) {
    :global(.tg-stat-grid:has(> :nth-child(7):last-child)) {
      --stats-per-row: 3;
    }
    :global(.tg-stat-grid:has(> :nth-child(8))) {
      --stats-per-row: 2;
    }
  }
  @container tg-stat-group (width < 21rem) {
    :global(.tg-stat-grid:has(> :nth-child(2):last-child)),
    :global(.tg-stat-grid:has(> :nth-child(3):last-child)) {
      --stats-per-row: 1;
    }
    :global(.tg-stat-grid:has(> :nth-child(5):last-child)),
    :global(.tg-stat-grid:has(> :nth-child(7):last-child)) {
      --stats-per-row: 2;
    }
  }
  @container tg-stat-group (width < 14rem) {
    :global(.tg-stat-grid) {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
