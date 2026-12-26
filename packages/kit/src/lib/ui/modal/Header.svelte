<script lang="ts">
  import type { Snippet } from "svelte";
  import { app, Button, CardHeader, hideModal } from "../../index.js";
  import { merge } from "../../utils/css.js";

  type Props = {
    title?: string;
    caption?: string;
    children?: Snippet;
    class?: string;
  };

  let { title = undefined, caption = undefined, class: classes = "", children }: Props = $props();
</script>

<CardHeader class={merge("sticky top-0 z-10 flex w-full", classes)}>
  {#if title || caption}
    <div class="flex w-full flex-row items-center justify-between">
      <div class="flex w-full flex-col">
        {#if title}
          <h4>{title}</h4>
        {/if}

        {#if caption}
          <p>{caption}</p>
        {/if}
      </div>

      <Button
        icon="close"
        ariaLabel="Close modal"
        onclick={() => {
          hideModal();
        }}
      />
    </div>
  {:else}
    {@render children?.()}
  {/if}
</CardHeader>
