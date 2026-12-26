<script lang="ts">
  import type { Snippet } from "svelte";
  import { Step } from "../../index.js";
  import { merge } from "../../utils/css.js";

  /**
   * One step of an AuthCard. Its body takes the space a taller step leaves over and keeps its content
   * at the bottom, so actions stay in the same place from step to step.
   */
  type Props = {
    id: string;
    title?: string;
    lead?: Snippet;
    footer?: Snippet;
    children?: Snippet;
    isCentered?: boolean;
  };

  let {
    id,
    title = "",
    lead = undefined,
    footer = undefined,
    children = undefined,
    isCentered = false
  }: Props = $props();
</script>

<Step {id}>
  {#if title}
    <h1 class="text-lg leading-7 font-semibold text-gray-1000">{title}</h1>
  {/if}
  {#if lead}
    <div class="mt-1 text-sm leading-6 text-gray-900">{@render lead()}</div>
  {/if}
  <div
    class:centered-status={isCentered && !title && !lead && !footer}
    class={merge(
      "flex flex-1 flex-col",
      title || lead ? "mt-6" : "",
      isCentered ? "items-center justify-center" : "justify-end"
    )}
  >
    {@render children?.()}
  </div>
  {#if footer}
    <p class="mt-5 text-xs leading-5 text-gray-800">{@render footer()}</p>
  {/if}
</Step>

<style>
  .centered-status {
    transform: translateY(calc(var(--auth-card-logo-height, 0px) / -2));
  }
</style>
