<script lang="ts">
  import { Spinner } from "../../index.js";
  import TitleTooltip from "../../ui/tooltip/TitleTooltip.svelte";
  import { merge } from "../../utils/css.js";
  import { motionFade } from "../../utils/motion.js";

  type Props = {
    label?: string;
    heading?: string | null;
    hasHeading?: boolean;
    class?: string;
  };

  let {
    label = "Thinking",
    heading = null,
    hasHeading = true,
    class: classes = ""
  }: Props = $props();
</script>

<div class={merge("space-y-2", classes)}>
  <div class="flex items-center gap-2 text-sm text-gray-900" role="status" aria-label={label}>
    <span class="flex h-5 w-4 shrink-0 items-center justify-center">
      <Spinner class="h-3.5 w-3.5" />
    </span>
    <TitleTooltip text={label} showWhenTruncated>
      {#snippet children(tooltip)}
        <span class="min-w-0 truncate" {@attach tooltip}>{label}</span>
      {/snippet}
    </TitleTooltip>
  </div>
  {#if hasHeading}
    <!-- The row keeps its height before the first heading and between headings, so nothing below
    it moves while they replace each other. -->
    <div class="relative ml-6 h-5" aria-live="off">
      {#key heading}
        {#if heading}
          <TitleTooltip text={heading} showWhenTruncated>
            {#snippet children(tooltip)}
              <p
                class="absolute inset-0 truncate text-xs leading-5 text-gray-900"
                transition:motionFade
                {@attach tooltip}
              >
                {heading}
              </p>
            {/snippet}
          </TitleTooltip>
        {/if}
      {/key}
    </div>
  {/if}
</div>
