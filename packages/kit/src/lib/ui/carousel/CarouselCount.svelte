<script lang="ts">
  import { merge } from "../../utils/css.js";
  import { getContext } from "./context.svelte.js";

  type Props = { class?: string };

  let { class: classes = "" }: Props = $props();

  const carousel = getContext();
</script>

<!-- Read out as it changes, so a screen reader hears where the carousel moved to. -->
<span class={merge("tabular-nums", classes)} aria-live="polite" data-tg-carousel-count>
  {carousel.index + 1} of {carousel.count}
</span>
