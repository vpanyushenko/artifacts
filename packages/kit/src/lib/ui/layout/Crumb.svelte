<script module lang="ts">
  // Source-order sequence shared across all crumb instances. Assigned at init (siblings initialise
  // in source order), so the parent can sort registered configs back into trail order even though
  // it renders from configs, not DOM children.
  let _seq = 0;
  function nextSeq() {
    return ++_seq;
  }
</script>

<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import type { Snippet } from "svelte";
  import { Button } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { getContext } from "./context.svelte.js";
  import { getCrumbsContext } from "./crumbs-context.svelte.js";

  type Props = {
    href?: string;
    label?: string;
    iconUrl?: string;
    icon?: Snippet;
    badge?: Snippet;
    dropdown?: Snippet;
    dropdownId?: string;
    switchLabel?: string;
    switchShortcut?: string;
    collapse?: "mobile" | "never";
    current?: boolean;
    isLoading?: boolean;
    children?: Snippet;
    class?: string;
  };

  let {
    href = undefined,
    label = "",
    iconUrl = undefined,
    icon = undefined,
    badge = undefined,
    dropdown = undefined,
    dropdownId = undefined,
    switchLabel = undefined,
    switchShortcut = undefined,
    collapse = "mobile",
    current = false,
    isLoading = false,
    children = undefined,
    class: classes = ""
  }: Props = $props();

  const layout = getContext();
  if (layout) layout.has_nav_wrapper = true;

  const crumbs = getCrumbsContext();

  const seq = nextSeq();
  const id = `crumb_${seq}`;

  onMount(() => {
    if (!crumbs) return;

    crumbs.register({
      id,
      order: seq,
      href,
      label,
      iconUrl,
      icon,
      badge,
      dropdown,
      dropdownId,
      switchLabel,
      switchShortcut,
      collapse,
      current,
      isLoading
    });
  });

  // Keep the parent's registered copy synced when reactive props change (async-loaded names, etc.).
  $effect(() => {
    if (!crumbs) return;

    crumbs.update(id, {
      href,
      label,
      iconUrl,
      icon,
      badge,
      dropdown,
      dropdownId,
      switchLabel,
      switchShortcut,
      collapse,
      current,
      isLoading
    });
  });

  onDestroy(() => {
    if (crumbs) crumbs.unregister(id);
  });
</script>

{#if !crumbs}
  <!-- Standalone: no <LayoutCrumbs> parent, so render self (backwards-compatible with hand-rolled navs). -->
  {@render children?.()}
  {#if label}
    <Button
      {href}
      {label}
      theme="ghost"
      class={merge("w-fit min-w-fit px-2", classes)}
      align="center"
    />
  {/if}
{/if}
