<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { merge } from "../../utils/css.js";
  import { initColumnGrid } from "./context.svelte.js";

  /**
   * Forwards any remaining HTML attributes to the grid element, so a consumer can give a section an
   * `id` to link to, a `data-*` hook, or an aria role without the container having to grow a prop per
   * attribute. `class` stays explicit because it is merged rather than replaced.
   */
  type Props = {
    class?: string;
    children?: Snippet;
    padding?: boolean;
  } & Omit<HTMLAttributes<HTMLDivElement>, "children" | "class">;

  let { class: classes = "", children, padding = true, ...props }: Props = $props();

  // Owns the registry that lets a visible Column absorb a hidden sibling's col-span.
  initColumnGrid();
</script>

<!-- <div class={merge("mx-auto max-w-7xl", classes)} class:md:my-16={padding} class:my-8={padding}>
  <div
    class:gap-x-8={padding}
    class:gap-y-8={padding}
    class="mx-auto grid grid-cols-1 grid-rows-1 items-start space-x-0 md:mx-0 md:max-w-none md:grid-cols-12"
  >
    {@render children?.()}
  </div>
</div> -->

<div
  class:gap-x-8={padding}
  class:gap-y-8={padding}
  class:my-8={padding}
  class={merge(
    "mx-auto space-x-0 grid max-w-[calc(80rem/var(--ui-scale-effective,1))] grid-cols-1 grid-rows-1 items-start md:mx-0 md:max-w-none md:grid-cols-12",
    classes
  )}
  {...props}
>
  {@render children?.()}
</div>
