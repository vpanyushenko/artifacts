<script lang="ts">
  import AnchoredTooltip from "../tooltip/AnchoredTooltip.svelte";
  import { splitFileNameEnding } from "./files.js";

  type Props = {
    /** The id the chip under the pointer carries while its tooltip shows. */
    anchorId: string;
    label: string;
    /**
     * The file name the label starts with: wider than the window, it is cut in the middle and keeps
     * its ending with the extension, on its one line.
     */
    name?: string;
    isShowing: boolean;
    /** Merges onto the popover, such as to wrap a long value in place of the one line. */
    class?: string;
  };

  let { anchorId, label, name = "", isShowing, class: classes = "" }: Props = $props();

  let name_parts = $derived(name && label.startsWith(name) ? splitFileNameEnding(name) : null);
</script>

<!-- A chip is markup in the editor, not a component a tooltip could wrap. -->
<AnchoredTooltip {anchorId} {isShowing} class={classes}>
  {#if name_parts}
    <!-- The two halves touch: a space between them would show, as the name keeps its own spaces. -->
    <span class="flex min-w-0 whitespace-pre"
      ><span class="truncate">{name_parts[0]}</span><span class="shrink-0"
        >{name_parts[1]}{label.slice(name.length)}</span
      ></span
    >
  {:else}
    {label}
  {/if}
</AnchoredTooltip>
