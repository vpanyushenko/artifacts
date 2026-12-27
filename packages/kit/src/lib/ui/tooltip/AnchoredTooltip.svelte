<script lang="ts">
  import type { Snippet } from "svelte";
  import { initContext } from "./context.svelte.js";
  import TooltipPopover from "./Popover.svelte";

  // Kit's tooltip over an element named by its id, shown when it's told to: for one no wrapper can
  // go around (a tab in its tablist, a chip in an editor) and one timed by its own hint. Mounted
  // beside the element, so the tooltip context it opens reaches nothing inside it.
  type Props = {
    anchorId: string;
    isShowing: boolean;
    /** Merges onto the popover, such as to wrap a long value in place of the one line. */
    class?: string;
    children: Snippet;
  };

  let { anchorId, isShowing, class: classes = "", children }: Props = $props();

  const context = initContext();

  $effect.pre(() => {
    context.root_id = anchorId;
    context.is_showing = isShowing;
  });
</script>

<TooltipPopover class={classes}>{@render children()}</TooltipPopover>
