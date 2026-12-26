<script lang="ts">
  import { merge } from "../../utils/css.js";
  import { getContext } from "./context.svelte.js";

  type Props = {
    /** Each item's picture, in the items' order; an item with none leaves the backdrop dark. */
    sources: (string | null | undefined)[];
    class?: string;
  };

  let { sources, class: classes = "" }: Props = $props();

  const carousel = getContext();
</script>

<!-- The item shown's picture, blurred and darkened behind everything, so the bars around it sit in
     its colors. Its neighbors are drawn too and they cross-fade, so moving on never waits for one
     to load; each is blurred at an eighth of its size and scaled up, for a sixty-fourth of the
     cost. -->
<div
  class={merge("pointer-events-none absolute inset-0 overflow-hidden bg-black", classes)}
  aria-hidden="true"
  data-tg-carousel-backdrop
>
  {#each sources as source, at (at)}
    <!-- The shown picture and its neighbors, so the next one is ready to fade in. -->
    {#if source && Math.abs(at - carousel.index) <= 1}
      <img
        src={source}
        alt=""
        class={[
          "absolute top-0 left-0 h-[12.5%] w-[12.5%] origin-top-left scale-[8] object-cover blur-md transition-opacity duration-[var(--motion-duration-gentle)]",
          at === carousel.index ? "opacity-100" : "opacity-0"
        ]}
      />
    {/if}
  {/each}
  <div class="absolute inset-0 bg-black opacity-60"></div>
</div>
