<script lang="ts">
  import { onMount } from "svelte";
  import type { Snippet } from "svelte";
  import { formatShortcut, IS_MAC } from "./shortcuts.svelte.js";

  type Props = {
    keys?: string;
    label?: string;
    /** "xsmall" is 16px, for a hint inside a small (24px) control; "small" 20px; "medium" 24px. */
    size?: "xsmall" | "small" | "medium";
    class?: string;
    hideOnTouch?: boolean;
    /** Makes a `label` hint a button of its own; without it the hint is plain text, no stop for Tab. */
    onclick?: (event: MouseEvent) => void;
    children?: Snippet;
  };

  let {
    keys = "",
    label = "",
    size = "medium",
    class: classes = "",
    hideOnTouch = true,
    children,
    onclick = undefined,
    ...props
  }: Props = $props();

  // Keep the initial client render aligned with SSR, then resolve `mod` for the real platform.
  let is_mac = $state(false);
  onMount(() => {
    is_mac = IS_MAC;
  });

  const formatted_shortcut = $derived(keys ? formatShortcut(keys, is_mac) : "");
  const sequence_labels = $derived.by(() => {
    if (!keys) return [];

    return formatted_shortcut.split(" then ");
  });

  const KEY_BASE =
    "inline-flex items-center justify-center rounded-sm border border-gray-500 font-sans text-gray-600";

  // A single-glyph key gets a fixed square (equal width and height). Multi-character keys such as
  // Esc, Tab, or ⌘K keep the square height but grow horizontally with padding.
  function keyChipClass(key_label: string) {
    const is_single = [...key_label].length === 1;

    if (size === "xsmall") {
      return `${KEY_BASE} text-[10px] leading-none ${is_single ? "h-4 w-4" : "h-4 min-w-4 px-1"}`;
    }

    if (size === "small") {
      return `${KEY_BASE} text-[10px] leading-none ${is_single ? "h-5 w-5" : "h-5 min-w-5 px-1.5"}`;
    }

    return `${KEY_BASE} text-xs ${is_single ? "h-6 w-6" : "h-6 min-w-6 px-1.5"}`;
  }
</script>

{#if keys}
  <span
    {onclick}
    aria-label={formatted_shortcut}
    class="inline-flex w-min items-center gap-1 whitespace-nowrap {hideOnTouch
      ? '[@media(hover:none)]:hidden [@media(pointer:coarse)]:hidden'
      : ''} {classes}"
    {...props}
  >
    {#each sequence_labels as key_label, index (`${key_label}-${index}`)}
      {#if index > 0}
        <span class={size === "medium" ? "text-[10px] text-gray-600" : "text-[9px] text-gray-600"}>
          then
        </span>
      {/if}
      <kbd class={keyChipClass(key_label)}>
        {key_label}
      </kbd>
    {/each}
  </span>
{:else}
  <kbd
    {onclick}
    role={onclick ? "button" : undefined}
    tabindex={onclick ? 0 : undefined}
    class="{keyChipClass(label)} {hideOnTouch
      ? '[@media(hover:none)]:hidden [@media(pointer:coarse)]:hidden'
      : ''} {classes}"
    {...props}
  >
    {#if children}
      {@render children?.()}
    {:else if label}
      <span class="whitespace-nowrap">
        {label}
      </span>
    {/if}
  </kbd>
{/if}
