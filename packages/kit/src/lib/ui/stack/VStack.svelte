<script lang="ts">
  import type { Snippet } from "svelte";
  import { merge } from "../../utils/css.js";

  /**
   * A vertical stack, sized by its content.
   *
   * Filling the parent is opt-in via `class="h-full"`. The stack must not do it by default: inside a
   * container with a definite height (DrawerBody is the one kit gives you) `height: 100%` makes a
   * two-item stack as tall as the drawer and pushes every following sibling below the fold.
   */
  type Props = { class?: string; children?: Snippet };

  let { class: classes = "", children, ...props }: Props = $props();

  // const intercepted_classes = classes.split(" ");
  // const gap_and_space_classes = intercepted_classes.filter(
  //   (c) => c.includes("gap-") || c.includes("space-")
  // );
  // const remaining_classes = intercepted_classes.filter(
  //   (c) => !c.includes("gap-") && !c.includes("space-")
  // );
  // const no_gap_classes = gap_and_space_classes.map((c) => `[&>*:not(.no-gap)]:${c}`);
  // const updated_classes = [...remaining_classes, ...no_gap_classes].join(" ");
</script>

<div
  class={merge("flex w-full flex-col items-start justify-start gap-2 self-start", classes)}
  {...props}
>
  {@render children?.()}
</div>
