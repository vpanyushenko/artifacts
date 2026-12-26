<script lang="ts">
  import { page } from "$app/state";
  import type { Snippet } from "svelte";
  import { app, SkeletonText } from "../../index.js";
  import { merge } from "../../utils/css.js";

  type Props = {
    title?: string;
    children?: Snippet;
    class?: string;
    isLoading?: boolean;
  };

  let {
    title = $bindable(page.url.pathname.split("/").pop()),
    children,
    class: classes = "",
    isLoading = false
  }: Props = $props();

  $effect(() => {
    // Re-assert on every navigation, not only when `title` changes. NavWrapper clears app.title on
    // beforeNavigate; a Header that survives a same-layout navigation (e.g. settings tabs, where the
    // layout's Header persists and `title` is unchanged) must re-set it, or the scroll-reveal
    // breadcrumb leaf stops appearing. Reading the pathname is what makes this re-run per navigation.
    void page.url.pathname;
    app.title = title;
  });
</script>

{#if isLoading}
  <div class="w-full">
    <SkeletonText class="h-7 w-3/4 rounded-md md:h-9 md:w-1/3" />
  </div>
{:else if title}
  <h1
    class={merge(
      "min-w-0 flex-1 text-2xl leading-7 font-bold text-gray-1000 sm:truncate sm:text-3xl sm:leading-9 sm:tracking-tight",
      classes
    )}
  >
    {title}
  </h1>
{/if}

{@render children?.()}
