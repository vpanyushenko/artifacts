<script lang="ts">
  import type { Snippet } from "svelte";
  import { merge } from "../../utils/css.js";
  import { setColumnIndexCounter } from "./column-context.svelte.js";
  import { initContext } from "./header-context.svelte.js";

  const id = $props.id();

  type Props = { children?: Snippet; class?: string };

  let { class: classes = "", children }: Props = $props();

  initContext({ id });
  // The header row's column counter, so header cells claim indices 0..N in document order (a header
  // that instead wraps its cells in a TableRow gets its counter from that row).
  setColumnIndexCounter();
</script>

<thead
  {id}
  class={merge(
    "w-full items-center border-b-[0.5px] border-gray-400 bg-background-200 sm:rounded-t-lg",
    classes
  )}
>
  {@render children?.()}
</thead>
