<script lang="ts">
  import type { Snippet } from "svelte";
  import { merge } from "../../utils/css.js";

  type Props = { title?: string; children?: Snippet; class?: string };

  let { title = "", children, class: classes = "" }: Props = $props();
</script>

<ul class={merge("space-y-1", classes)}>
  {#if title}
    <li class="list-none" role="presentation">
      <p class="mb-2 pl-1 text-xs leading-5 font-normal tracking-wider text-gray-700 uppercase">
        {title}
      </p>
    </li>
  {/if}
  {@render children?.()}
</ul>
