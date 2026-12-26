<script lang="ts">
  import { Button } from "../../index.js";
  import { getContext } from "./context.svelte.js";

  type Props = {
    theme?: "solid" | "soft" | "ghost" | "outline";
    size?: "small" | "medium" | "large";
    /** The arrow's own color, such as one that reads on a frosted button over a picture. */
    iconClass?: string;
    class?: string;
  };

  let {
    theme = undefined,
    size = undefined,
    iconClass = undefined,
    class: classes = ""
  }: Props = $props();

  const carousel = getContext();
</script>

<Button
  icon="chevronRight"
  ariaLabel="Next"
  {theme}
  {size}
  {iconClass}
  isDisabled={carousel.index >= carousel.count - 1}
  class={classes}
  onclick={() => carousel.move(1)}
/>
