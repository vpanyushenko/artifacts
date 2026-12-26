<script lang="ts">
  import { page } from "$app/state";
  import type { Snippet } from "svelte";
  import { Button } from "../button/index.js";
  import { HeaderContent, HeaderRoot } from "./index.js";

  type Props = {
    title?: string;
    isLoading?: boolean;
    children?: Snippet;
    class?: string;
    back?: "history" | `/${string}` | null;
  };

  let {
    title = $bindable(""),
    children,
    class: classes = "",
    back = null,
    isLoading = false
  }: Props = $props();
</script>

<HeaderRoot>
  {#if back === "history" && page.url.pathname !== "/"}
    <Button
      icon="left"
      ariaLabel="Go back"
      size="small"
      class="mr-2"
      onclick={() => {
        history.back();
      }}
    />
  {:else if back}
    <Button icon="left" ariaLabel="Go back" size="small" class="mr-2" href={back} />
  {/if}
  <HeaderContent bind:title class={classes} {isLoading}>
    {@render children?.()}
  </HeaderContent>
</HeaderRoot>
