<script lang="ts">
  import type { Snippet } from "svelte";
  import { CardFooter } from "../../index.js";
  import { merge } from "../../utils/css.js";

  type Props = { children?: Snippet; class?: string };

  let { children, class: classes = "" }: Props = $props();
</script>

<CardFooter class={merge("data-tg-drawer-footer z-10 w-full shrink-0", classes)}>
  {@render children?.()}
</CardFooter>
