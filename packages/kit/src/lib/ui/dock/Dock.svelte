<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { merge } from "../../utils/css.js";

  /**
   * A floating bar at the foot of its positioned container, over the content scrolling under it, such
   * as a player's controls or a thread's way back to the newest. Its parts are DockSegments: each
   * slides into the bar and out again, and the bar widens and narrows around them. With no segment
   * the bar is gone.
   */
  type Props = {
    children: Snippet;
    class?: string;
  } & Omit<HTMLAttributes<HTMLDivElement>, "children" | "class">;

  let { children, class: classes = "", ...props }: Props = $props();
</script>

<div class="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex justify-center pb-3">
  <div
    role="group"
    {...props}
    data-dock
    class={merge(
      "tg-dock pointer-events-auto flex max-w-[calc(100%-1rem)] [scrollbar-width:none] items-center overflow-x-auto rounded-full bg-background-100 p-1 shadow-lg ring-1 ring-gray-alpha-400",
      classes
    )}
  >
    {@render children()}
  </div>
</div>

<style>
  /* With no segment it fades and shrinks a little, on the snappy spring, and lands at once under
     reduced motion. */
  .tg-dock {
    transition-property: opacity, scale;
    transition-duration: var(--motion-duration-quick), var(--motion-glide-duration);
    transition-timing-function: var(--motion-ease-out), var(--motion-spring-snappy);
  }

  .tg-dock:not(:has(:global([data-dock-segment]))) {
    opacity: 0;
    scale: 0.92;
    pointer-events: none;
  }

  /* Segments wider than the room scroll sideways in the bar; focus scrolls a control into view. */
  .tg-dock::-webkit-scrollbar {
    display: none;
  }

  .tg-dock :global([data-dock-segment] + [data-dock-segment]) {
    margin-left: 0.25rem;
    padding-left: 0.25rem;
    border-left: 1px solid var(--gray-alpha-400);
  }
</style>
