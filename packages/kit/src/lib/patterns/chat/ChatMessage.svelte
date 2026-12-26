<script lang="ts">
  import { untrack } from "svelte";
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { merge } from "../../utils/css.js";
  import ChatAttachments from "./ChatAttachments.svelte";
  import { playSendPop } from "./send-motion.js";
  import type { ChatAttachment, ChatMessageVariant, ChatSide } from "./types.d.ts";

  type Props = {
    side?: ChatSide;
    variant?: ChatMessageVariant;
    authorName?: string;
    authorUrl?: string;
    timestamp?: string;
    meta?: string;
    attachments?: ChatAttachment[];
    /** Opens an attachment the app's own way, such as in a modal; see ChatAttachments. */
    onopenattachment?: (attachment: ChatAttachment) => void;
    /** The app's own mark for a failed attachment; see ChatAttachments. */
    failedMark?: Snippet<[ChatAttachment]>;
    isPending?: boolean;
    class?: string;
    children: Snippet;
    footer?: Snippet;
  } & Omit<HTMLAttributes<HTMLDivElement>, "children" | "class">;

  let {
    side = "start",
    variant = "bubble",
    authorName = undefined,
    authorUrl = undefined,
    timestamp = undefined,
    meta = undefined,
    attachments = [],
    onopenattachment = undefined,
    failedMark = undefined,
    isPending = false,
    class: classes = "",
    children,
    footer,
    ...props
  }: Props = $props();

  let header_parts = $derived([authorName, meta, timestamp].filter(Boolean));
  let has_header = $derived(Boolean(authorUrl) || header_parts.length > 0);

  // A bubble of the person's that appears right after a send pops in from its corner.
  function popIfSent(node: HTMLElement) {
    if (side !== "end") return;

    untrack(() => playSendPop(node));
  }
</script>

<div
  class={merge(
    "flex w-full min-w-0 flex-col gap-1",
    side === "end" ? "items-end" : "items-start",
    "transition-opacity duration-[var(--motion-duration-base)]",
    isPending ? "opacity-60" : "",
    classes
  )}
  {...props}
>
  {#if has_header}
    <div
      class={merge(
        "flex min-w-0 items-center gap-2 text-xs text-gray-900",
        side === "end" ? "flex-row-reverse" : ""
      )}
      data-chat-message-header={variant}
    >
      {#if authorUrl}
        <img
          src={authorUrl}
          alt=""
          class="h-5 w-5 shrink-0 rounded-full object-cover ring-1 ring-gray-alpha-300"
        />
      {/if}
      <span class="flex min-w-0 items-center gap-1.5">
        {#if authorName}<span class="truncate font-semibold text-gray-1000">{authorName}</span>{/if}
        {#if meta}
          {#if authorName}<span aria-hidden="true" class="text-gray-700">·</span>{/if}
          <span class="truncate">{meta}</span>
        {/if}
        {#if timestamp}
          {#if authorName || meta}<span aria-hidden="true" class="text-gray-700">·</span>{/if}
          <span class="shrink-0">{timestamp}</span>
        {/if}
      </span>
    </div>
  {/if}

  {#if attachments.length > 0}
    <ChatAttachments {attachments} {side} onopen={onopenattachment} {failedMark} />
  {/if}

  <div
    data-chat-bubble={variant === "bubble" ? "" : undefined}
    data-chat-message-body
    {@attach popIfSent}
    class={variant === "bubble"
      ? merge(
          "max-w-[85%] rounded-2xl px-3 py-2 text-sm leading-[var(--chat-line-height)] break-words text-gray-1000",
          side === "end" ? "bg-gray-200" : "bg-gray-alpha-100"
        )
      : "w-full min-w-0 text-sm leading-[var(--chat-line-height)] break-words text-gray-1000"}
  >
    {@render children()}
  </div>

  {#if footer}
    <div class="text-xs text-gray-900">{@render footer()}</div>
  {/if}
</div>

<style>
  /* In a plain message a box first under the header (a tool call's chip, attachments, a question
     card) sits 8px below it; a line of words keeps the 4px gap, which its line height pads. A box is
     marked data-chat-box, Kit's own and an app's alike, and counts as first while each element
     around it, up to the body, comes first too. A code block brings its own room above it. */
  :global([data-chat-message-header="plain"] + [data-chat-box]),
  :global(
    [data-chat-message-header="plain"]
      + [data-chat-message-body]:has(
        > [data-chat-box]:first-child,
        > :first-child > [data-chat-box]:first-child,
        > :first-child > :first-child > [data-chat-box]:first-child,
        > :first-child > :first-child > :first-child > [data-chat-box]:first-child
      )
  ) {
    margin-top: 0.25rem;
  }
</style>
