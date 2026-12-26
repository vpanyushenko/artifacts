<script lang="ts">
  import { merge } from "../../utils/css.js";
  import { getContext, getFieldErrorId } from "./context.svelte.js";
  import type { CaptionProps } from "./types.d.ts";

  let { caption = $bindable(""), children, class: classes = "" }: CaptionProps = $props();

  // The field this caption is under, if it's in one. A field with no label shows its error in the
  // caption's place, so nothing around it moves (Label.svelte picks the place).
  const ctx = getContext();

  $effect.pre(() => {
    if (ctx) ctx.has_caption = Boolean(caption || children);
  });

  const shows_error = $derived(Boolean(ctx?.error) && ctx?.error_line === "caption");
</script>

{#if shows_error}
  <p id={getFieldErrorId(ctx.id)} class={merge("mt-2 text-sm text-error", classes)}>
    {ctx.error}
  </p>
{:else if caption}
  <p class={merge("mt-2 text-sm text-gray-900", classes)}>{caption}</p>
{:else}
  {@render children?.()}
{/if}
