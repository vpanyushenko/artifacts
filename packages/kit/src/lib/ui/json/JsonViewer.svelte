<script lang="ts">
  import { Button, showToast } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { tokenizeJson } from "./highlight.js";

  type Props = {
    data: any;
    class?: string;
  };

  let { data, class: classes = "" }: Props = $props();

  let raw = $derived(
    typeof data === "string" ? data : (JSON.stringify(data, null, 2) ?? String(data))
  );

  let tokens = $derived(tokenizeJson(raw));

  async function copyToClipboard() {
    await navigator.clipboard.writeText(raw);
    showToast("Copied to clipboard");
  }
</script>

<div
  class={merge(
    "json-viewer group relative overflow-hidden rounded-lg bg-background-200 ring-1 ring-gray-200",
    classes
  )}
>
  <div class="absolute top-2 right-2 opacity-0 transition-opacity group-hover:opacity-100">
    <Button
      icon="copy"
      ariaLabel="Copy JSON"
      size="small"
      theme="ghost"
      onclick={copyToClipboard}
    />
  </div>
  <!-- prettier-ignore -->
  <pre class="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-gray-900">{#each tokens as token, index (index)}{#if token.type === "plain"}{token.value}{:else}<span class={`json-${token.type}`}>{token.value}</span>{/if}{/each}</pre>
</div>

<style>
  .json-viewer :global(.json-key) {
    color: var(--color-blue-900);
  }

  .json-viewer :global(.json-string) {
    color: var(--color-teal-900);
  }

  .json-viewer :global(.json-keyword) {
    color: var(--color-red-900);
  }

  .json-viewer :global(.json-number) {
    color: var(--color-purple-900);
  }
</style>
