<script lang="ts">
  import { onMount } from "svelte";
  import type { Snippet } from "svelte";
  import type { DOMAttributes } from "svelte/elements";
  import { merge } from "../../utils/css.js";
  import { getCardContext, initCardContext } from "./context.svelte.js";
  import type { CardContext } from "./context.svelte.js";

  type Props = {
    title?: string;
    caption?: string;
    /**
     * Small is a compact header, 36px tall at full scale with its title alone, as a small table's
     * rows are: a text-sm title over a text-xs caption, the type of a row's label and its second
     * line, and an action beside it at the small Button size. Default is `"medium"`
     */
    size?: "small" | "medium";
    children?: Snippet;
    class?: string;
  } & DOMAttributes<HTMLDivElement>;

  let {
    title = undefined,
    caption = undefined,
    size = "medium",
    class: classes = "",
    children,
    ...props
  }: Props = $props();

  let ref: HTMLDivElement | undefined;
  let context = $state<CardContext>();

  onMount(() => {
    const wrapper = ref?.closest(".data-tg-card-wrapper");

    if (wrapper) {
      context = getCardContext(wrapper.id);
      context.has_header = true;
    }
  });
</script>

<div
  bind:this={ref}
  class={merge(
    "flex flex-row items-center gap-x-4 border-b-[0.5px] border-gray-400 bg-background-200 sm:rounded-t-lg",
    size === "small" ? "py-1.5" : "py-4",
    // Its sides are the card's (Card's padding), 16px unless the card is tight.
    "pr-[var(--tg-padding-right,1rem)] pl-[var(--tg-padding-left,1rem)]",
    // $context.has_body || $context.has_footer ? "" : "sm:rounded-b-lg",
    classes
  )}
  {...props}
>
  <!-- The title block takes the room; the action takes what it needs. Both sides used to be
       `flex-1`, which split the header 50/50 regardless of content: a single icon button claimed
       half the width and capped the caption at the other half, wrapping it several words early.
       That is why consumers hand-rolled their own header rows instead of passing title/caption plus
       an action, which this component has always supported. `min-w-0` lets the title block actually
       shrink (a flex item's default min-width is auto, which would otherwise refuse to give ground
       and push the action off the edge). -->
  {#if title || caption}
    <div class="flex min-w-0 flex-1 flex-col">
      <!-- One 24px line either size, a small Button's height, so an action beside the title
           neither grows the header nor sits off its middle. On a phone a long title wraps onto
           more lines beside the action instead, every word shown, as a heading passed as a child
           and the page title (header/Content.svelte) do; from sm up it truncates. -->
      <h2
        class={[
          "leading-6 font-semibold break-words text-gray-1000 sm:truncate",
          size === "small" ? "text-sm" : "text-base"
        ]}
      >
        {title}
      </h2>
      <p class={size === "small" ? "text-xs" : ""}>{caption}</p>
    </div>
  {/if}

  {#if children}
    <!-- A heading passed as a child takes the room its neighbours leave: they give way first, down
         to what they hold (an action's HStack that fills the row shrinks to its buttons), and only
         then does the heading, which wraps onto more lines beside them, as a page title does on a
         phone, rather than run past the card. -->
    <div
      class={merge(
        "flex flex-row items-center gap-x-2 [&>:is(h1,h2,h3,h4,h5)]:min-w-0 [&>:is(h1,h2,h3,h4,h5)]:break-words [&>:not(h1,h2,h3,h4,h5)]:shrink-[999]",
        // With a title the children slot is an action rail: hug the content, pin it right, and
        // `self-start` so it stays at the top rather than drifting to the middle of a title block
        // that a caption has made two or three lines tall. The header root is items-center, which
        // is right for the title block itself but wrong for the action. With no title the slot is
        // the whole header, so it keeps flex-1 and the old behaviour, plus min-w-0 so long content
        // (a row of chips) wraps and truncates inside the card instead of widening the header past it.
        title || caption ? "shrink-0 justify-end self-start" : "min-w-0 flex-1"
      )}
    >
      {@render children?.()}
    </div>
  {/if}
</div>
