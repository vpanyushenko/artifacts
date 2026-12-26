<script lang="ts">
  import type { Snippet } from "svelte";
  import { merge } from "../../index.js";
  import { setTableBodyContext } from "./body-context.svelte.js";
  import { createTableBodyMotion, setTableBodyMotion } from "./row-motion.js";

  const generated_id = $props.id();

  type Props = {
    id?: string;
    children?: Snippet;
    class?: string;
    animateLoad?: boolean;
    animateChanges?: boolean;
    /**
     * Which rows light under the pointer and keyboard focus: those that open something (a list), or
     * every row (a list whose rows hold controls but open nothing).
     */
    highlightRows?: "opening" | "all";
  };

  let {
    id = generated_id,
    class: classes = "",
    animateLoad = false,
    animateChanges = false,
    highlightRows = "opening",
    children
  }: Props = $props();

  setTableBodyContext({
    get highlightRows() {
      return highlightRows;
    }
  });

  const motion = createTableBodyMotion({
    get animateLoad() {
      return animateLoad;
    },
    get animateChanges() {
      return animateChanges;
    }
  });

  setTableBodyMotion(motion);
</script>

<!-- Each row draws the line above it, not `divide-y`, which in Tailwind 4 draws it below and gives way
to a row's own border. -->
<tbody
  {id}
  {@attach motion.observe}
  class={merge(
    "bg-background-100 [&>:not([hidden]):not(:first-child)]:border-t [&>:not([hidden]):not(:first-child)]:border-b-0 [&>:not([hidden]):not(:first-child)]:border-gray-200",
    classes
  )}
>
  {@render children?.()}
</tbody>
