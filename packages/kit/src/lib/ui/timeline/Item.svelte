<script lang="ts">
  import type { Snippet } from "svelte";
  import { merge } from "../../utils/css.js";

  type Props = { children?: Snippet; class?: string };

  let { children, class: classes = "" }: Props = $props();
</script>

<li class={merge("relative flex gap-x-4", classes)}>
  {@render children?.()}
</li>
