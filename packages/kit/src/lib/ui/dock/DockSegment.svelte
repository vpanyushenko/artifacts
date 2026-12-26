<script lang="ts">
  import type { Snippet } from "svelte";
  import { untrack } from "svelte";
  import { merge } from "../../utils/css.js";
  import { motionMorph, motionSlide } from "../../utils/motion.js";

  /**
   * One part of a Dock: it slides open to its width as it joins the bar and closes as it leaves. A
   * new `key` (a player now driving another demo, a button now going somewhere else) morphs it: its
   * width springs to the new content's as that fades in.
   */
  type Props = {
    /** What the segment shows; a change morphs it into the new content. */
    key?: string;
    children: Snippet;
    class?: string;
  };

  let { key = "", children, class: classes = "" }: Props = $props();

  let element: HTMLDivElement | undefined = $state();
  let width_before: number | null = null;

  $effect.pre(() => {
    void key;

    width_before = untrack(() => element?.getBoundingClientRect().width ?? null);
  });

  $effect(() => {
    void key;

    const node = untrack(() => element);

    if (node && width_before !== null) motionMorph(node, width_before);
  });
</script>

<div
  data-dock-segment
  class="flex shrink-0 items-center overflow-hidden"
  transition:motionSlide={{ axis: "x", duration: "base" }}
>
  <div
    bind:this={element}
    class={merge("flex items-center overflow-hidden whitespace-nowrap", classes)}
  >
    {@render children()}
  </div>
</div>
