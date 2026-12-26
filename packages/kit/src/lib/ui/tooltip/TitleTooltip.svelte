<script lang="ts">
  import type { Snippet } from "svelte";
  import { untrack } from "svelte";
  import type { Attachment } from "svelte/attachments";
  import { createShortcutHint } from "../shortcuts/shortcut-hint.svelte.js";
  import { initContext } from "./context.svelte.js";
  import TooltipPopover from "./Popover.svelte";

  type Props = {
    text: string;
    /** Shows only while the element's text is cut off, naming it whole. */
    showWhenTruncated?: boolean;
    placement?: "top" | "bottom" | "left" | "right";
    /** Draws the element the tooltip names; it takes the attachment it is given. */
    children: Snippet<[Attachment<HTMLElement>]>;
  };

  let { text, showWhenTruncated = false, placement = "top", children }: Props = $props();

  // What an element's title would say, in Kit's tooltip, timed as every Kit tooltip is: the page's
  // warm-up under the pointer, at once from a key. It points Kit's popover at the element by its id,
  // as a rich textarea's chips do, so no wrapper takes focus or a click around text or inside a
  // button.
  // Whether the text is cut off is measured as the tooltip would show, from the pointer or a key: a
  // label shown whole shows no tooltip, and so leaves the page's warm-up as it was.
  const generated_id = $props.id();
  const hint = createShortcutHint({
    canShow: () => Boolean(text) && (!showWhenTruncated || isCut())
  });
  const context = initContext({ placement: untrack(() => placement) });

  let named_element: HTMLElement | undefined;

  function isCut() {
    return Boolean(named_element && named_element.scrollWidth - named_element.clientWidth > 1);
  }

  $effect.pre(() => {
    context.is_showing = hint.is_visible && Boolean(text);
  });

  function attachTooltip(node: HTMLElement) {
    if (!node.id) node.id = generated_id;

    named_element = node;
    context.root_id = node.id;

    const detach_hint = hint.attach(node);

    return () => {
      if (named_element === node) named_element = undefined;

      detach_hint();
    };
  }
</script>

{@render children(attachTooltip)}
<!-- The element already says the text (or its label does), so a screen reader reads it there once
     and never as part of a button around both. -->
<TooltipPopover><span aria-hidden="true">{text}</span></TooltipPopover>
