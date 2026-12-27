<script lang="ts">
  import type { Snippet } from "svelte";
  import { CardBody } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { keepReadingPlace } from "../../utils/reading-place.js";

  type Props = {
    children?: Snippet;
    class?: string;
    tableLayout?: "auto" | "inset";
  };

  let { children, class: classes = "", tableLayout = "auto" }: Props = $props();

  // From the spacer, since the scroller is the Card's own body around it.
  function keepBodyPlace(spacer: HTMLElement) {
    if (spacer.parentElement) return keepReadingPlace(spacer.parentElement);
  }
</script>

<!--
  `min-w-0` is load bearing. As a flex item this body defaults to `min-width: auto`, so it refuses to
  shrink below the widest thing inside it: one long unbreakable string, or a `table-auto` table, and
  the body grows past the drawer, which then clips it and puts the content out of reach. With the
  floor removed the body keeps the drawer's width and over-wide content scrolls inside it instead.
-->
<CardBody
  {tableLayout}
  class={merge("data-tg-is-drawer h-full min-w-0 grow overflow-x-auto overflow-y-auto", classes)}
>
  {@render children?.()}
  <div data-tg-drawer-spacer class="h-4 shrink-0" {@attach keepBodyPlace}></div>
</CardBody>
