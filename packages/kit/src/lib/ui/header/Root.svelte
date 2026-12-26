<script lang="ts">
  import type { Snippet } from "svelte";
  import { app, titleCase } from "../../index.js";
  import { merge } from "../../utils/css.js";

  type Props = { children?: Snippet; class?: string };

  let { children, class: classes = "" }: Props = $props();
</script>

<svelte:head>
  {#if app.title}
    <title>{titleCase(app.title)}</title>
  {/if}
</svelte:head>

<div
  id="tailglow-header-root"
  class={merge("mb-4 flex items-center justify-between px-4 sm:px-0", classes)}
>
  {@render children?.()}
</div>
