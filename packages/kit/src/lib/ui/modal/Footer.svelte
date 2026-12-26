<script lang="ts">
  import type { Snippet } from "svelte";
  import { CardFooter } from "../../index.js";
  import { merge } from "../../utils/css.js";

  type Props = { children?: Snippet; class?: string };

  let { children, class: classes = "" }: Props = $props();
</script>

<CardFooter class={merge("sticky bottom-0 z-10 space-x-2 w-full", classes)}>
  {@render children?.()}
</CardFooter>
