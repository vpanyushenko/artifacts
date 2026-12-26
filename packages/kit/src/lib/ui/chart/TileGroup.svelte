<script lang="ts">
  import { merge } from "#lib/utils/css.js";
  import type { Snippet } from "svelte";

  type Props = {
    minWidth?: number;
    children?: Snippet;
    class?: string;
  };

  let { minWidth = 160, children, class: classes = "" }: Props = $props();
</script>

<!-- min(…, 100%) keeps a track from outgrowing a container narrower than minWidth, which is the
     horizontal overflow this group exists to prevent. -->
<div
  class={merge("grid w-full justify-items-center gap-4", classes)}
  style="grid-template-columns: repeat(auto-fit, minmax(min({minWidth}px, 100%), 1fr));"
>
  {@render children?.()}
</div>
