<script lang="ts">
  import type { Snippet } from "svelte";
  import { CopyButton, HStack, Tooltip, VStack } from "../../index.js";
  import { merge } from "../../utils/css.js";

  /**
   * A labeled, copyable value.
   *
   * The label and any actions sit on the top row; the value renders on its OWN row below and
   * truncates. Because the value never shares a row with those controls, a long URL/token/id can't
   * fight them for width (the failure mode of value+button crammed into one table cell). The value
   * shows a hover tooltip only when it is actually clipped.
   *
   * With no label and no actions there is nothing to put on a top row, so the copy button joins the
   * value instead of reserving an empty one. That stays safe because the value carries `min-w-0` and
   * yields to the button rather than pushing it out.
   */
  type Props = {
    label?: string;
    value: string;
    copyText?: string;
    caption?: string;
    mono?: boolean;
    copyable?: boolean;
    plain?: boolean;
    actions?: Snippet;
    class?: string;
  };

  let {
    label,
    value,
    copyText,
    caption,
    mono = true,
    copyable = true,
    plain = false,
    actions,
    class: classes = ""
  }: Props = $props();
</script>

<div class={merge("w-full min-w-0", plain ? "" : "rounded-lg bg-background-200 p-3", classes)}>
  <VStack class="gap-1">
    {#if label || actions}
      <HStack class="w-full items-center gap-2">
        <small class="w-full min-w-0 truncate text-gray-900">{label}</small>
        {@render actions?.()}
        {#if copyable}
          <CopyButton text={copyText ?? value} size="small" />
        {/if}
      </HStack>
    {/if}

    <HStack class="w-full items-center gap-2">
      <Tooltip label={value} fill showWhenTruncated>
        <p class={merge("w-full truncate text-sm", mono ? "font-mono" : "")}>{value}</p>
      </Tooltip>
      {#if copyable && !label && !actions}
        <CopyButton text={copyText ?? value} size="small" />
      {/if}
    </HStack>
    {#if caption}
      <small class="text-gray-900">{caption}</small>
    {/if}
  </VStack>
</div>
