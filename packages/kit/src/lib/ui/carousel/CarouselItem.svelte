<script lang="ts">
  import type { Snippet } from "svelte";
  import { merge } from "../../utils/css.js";
  import { getContext } from "./context.svelte.js";

  type Props = {
    /**
     * A picture drawn blurred behind the item, filling what the item leaves around itself, such as
     * the picture itself: a letterbox that takes the picture's own colors, light or dark.
     */
    backdropSrc?: string;
    children: Snippet;
    class?: string;
  };

  let { backdropSrc = undefined, children, class: classes = "" }: Props = $props();

  // Items this far from the one shown are drawn, so a swipe always has its neighbor ready; the rest
  // keep their place empty, so a carousel of a hundred draws three.
  const DRAWN_DISTANCE = 1;

  const carousel = getContext();

  let element: HTMLDivElement | undefined = $state();
  let at = $derived(element ? carousel.items.indexOf(element) : -1);
  let is_drawn = $derived(at >= 0 && Math.abs(at - carousel.index) <= DRAWN_DISTANCE);

  function register(node: HTMLDivElement) {
    return carousel.register(node);
  }
</script>

<!-- Only the item shown takes focus and clicks, so Tab never reaches one off to the side. -->
<div
  bind:this={element}
  class={merge(
    "relative flex h-full w-full shrink-0 items-center justify-center overflow-hidden",
    classes
  )}
  role="group"
  aria-roledescription="slide"
  aria-label={at >= 0 ? `${at + 1} of ${carousel.count}` : undefined}
  inert={at !== carousel.index}
  data-tg-carousel-item
  {@attach register}
>
  {#if is_drawn}
    {#if backdropSrc}
      <!-- Blurred at an eighth of its size and scaled up: the same soft colors for a sixty-fourth
           of the blur's cost, so a swipe never waits on it. -->
      <div class="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <img
          src={backdropSrc}
          alt=""
          class="absolute top-0 left-0 h-[12.5%] w-[12.5%] origin-top-left scale-[8] object-cover opacity-60 blur-xs"
        />
      </div>
    {/if}
    <div class="relative flex h-full w-full items-center justify-center">
      {@render children()}
    </div>
  {/if}
</div>
