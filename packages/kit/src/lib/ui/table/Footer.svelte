<script lang="ts">
  import type { Snippet } from "svelte";
  import { merge } from "../../utils/css.js";
  import { initContext } from "./footer-context.svelte.js";

  const id = $props.id();

  type Props = { children?: Snippet; class?: string };

  let { children, class: classes = "" }: Props = $props();

  initContext({ id });
</script>

<tfoot
  {id}
  class={merge("border-t-[0.5px] border-gray-400 bg-background-200 p-6 sm:rounded-b-lg", classes)}
>
  {@render children?.()}
</tfoot>
