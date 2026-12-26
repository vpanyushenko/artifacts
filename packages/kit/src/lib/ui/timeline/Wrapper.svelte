<script lang="ts">
  import type { Snippet } from "svelte";
  import { merge } from "../../utils/css.js";

  type Props = { class?: string; children: Snippet };

  let { children, class: classes = "" }: Props = $props();
</script>

<ul role="list" class={merge("space-y-6", classes)}>
  {@render children?.()}
</ul>
