<script lang="ts">
  import type { Snippet } from "svelte";
  import { merge } from "../../utils/css.js";

  type Props = {
    title: string;
    message?: string;
    children?: Snippet;
    class?: string;
  };

  let { title, message = "", children, class: classes = "" }: Props = $props();
</script>

<section
  class={merge(
    "flex min-h-[50vh] w-full items-center justify-center px-4 py-12 text-center",
    classes
  )}
>
  <div class="flex w-full max-w-lg flex-col items-center gap-3">
    <h1 class="text-xl font-semibold text-gray-1000">{title}</h1>
    {#if message}
      <p class="text-pretty text-gray-900">{message}</p>
    {/if}
    {@render children?.()}
  </div>
</section>
