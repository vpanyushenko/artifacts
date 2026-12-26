<script lang="ts">
  import type { Snippet } from "svelte";
  import { TooltipPopover, TooltipWrapper } from "./index.js";

  type Props = {
    placement?: "top" | "bottom" | "left" | "right";
    isShowing?: boolean;
    label: string;
    class?: string;
    children?: Snippet;
    fill?: boolean;
    showWhenTruncated?: boolean;
    /**
     * Shows as Kit's other tooltips do: after a wait under the pointer on the first control, then
     * at once while the pointer moves between controls. Focus moved by a key shows it at once
     * either way.
     */
    warmUp?: boolean;
  };

  let {
    placement = "top",
    label = "",
    children,
    class: classes = "",
    isShowing = $bindable(false),
    fill = false,
    showWhenTruncated = false,
    warmUp = true
  }: Props = $props();

  const description_id = $props.id();
</script>

<TooltipWrapper
  bind:isShowing
  {placement}
  class={classes}
  {fill}
  {showWhenTruncated}
  {warmUp}
  describedBy={label ? description_id : undefined}
>
  {#if label}
    <!-- The popover exists only while it shows, so the control is described by this hidden copy,
         read with it as soon as it has focus (a disabled button's reason among them) and never on
         its own. -->
    <span id={description_id} hidden data-tooltip-description>{label}</span>
    <TooltipPopover>
      <p>{label}</p>
    </TooltipPopover>
  {/if}
  {@render children?.()}
</TooltipWrapper>
