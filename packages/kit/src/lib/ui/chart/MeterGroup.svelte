<script lang="ts">
  import type { Snippet } from "svelte";
  import { merge } from "../../utils/css.js";
  import type { CssLengthPercentage } from "./meter.d.ts";
  import { initContext } from "./meterContext.svelte.js";

  type Props = {
    labelWidth?: CssLengthPercentage;
    valueWidth?: CssLengthPercentage;
    class?: string;
    children?: Snippet;
  };

  let {
    labelWidth = undefined,
    valueWidth = undefined,
    class: classes = "",
    children
  }: Props = $props();

  initContext();

  const columns = $derived(
    `${labelWidth ?? "max-content"} minmax(0, 1fr) ${valueWidth ?? "max-content"}`
  );
</script>

<div
  class={merge("grid items-center gap-x-3 gap-y-3", classes)}
  style:grid-template-columns={columns}
>
  {@render children?.()}
</div>
