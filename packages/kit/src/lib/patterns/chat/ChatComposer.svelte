<script lang="ts">
  import type { Snippet } from "svelte";
  import { setAttachmentLink } from "../../ui/input/attachment-link.js";
  import { isFileDrag, readPastedFiles } from "../../ui/input/files.js";
  import { isComposingKey } from "../../utils/composing.js";
  import { merge } from "../../utils/css.js";
  import { isImageAttachment, readFileLook } from "./attachments.js";
  import ChatAttachments from "./ChatAttachments.svelte";
  import { markSend } from "./send-motion.js";
  import type { ChatAttachment } from "./types.d.ts";

  type Props = {
    attachments?: ChatAttachment[];
    /**
     * Where the attachments show: as thumbnails above the text, as chips in the text where they
     * were pasted or dropped, or both. A rich textarea inside the composer keeps the chips: each
     * new attachment gets one where the caret was last, removing either the chip or the thumbnail
     * removes the attachment, and with both, hovering one fades the other attachments down.
     */
    attachmentPlacement?: "above" | "inline" | "both";
    onremoveattachment?: (attachment: ChatAttachment) => void;
    /**
     * Puts back an attachment the person removed, its thumbnail's remove or its chip, as ⌘Z brings
     * its chip back in a rich textarea's text (placement "inline" or "both"): the app adds it to
     * attachments again, at the index it had. ⌘⇧Z removes it again, through onremoveattachment.
     */
    onrestoreattachment?: (attachment: ChatAttachment, index: number) => void;
    /** Opens an attachment the app's own way, such as in a modal; see ChatAttachments. */
    onopenattachment?: (attachment: ChatAttachment) => void;
    /** The app's own mark for a failed attachment; see ChatAttachments. */
    failedMark?: Snippet<[ChatAttachment]>;
    onfiles?: (files: File[]) => void;
    class?: string;
    children: Snippet;
  };

  let {
    attachments = [],
    attachmentPlacement = "above",
    onremoveattachment = undefined,
    onrestoreattachment = undefined,
    onopenattachment = undefined,
    failedMark = undefined,
    onfiles = undefined,
    class: classes = "",
    children
  }: Props = $props();

  let hovered_attachment_id: string | null = $state(null);

  function findAttachment(id: string) {
    return attachments.find((attachment) => attachment.id === id);
  }

  // The attachments the person removed, as they were, where and in what turn, for a ⌘Z that brings
  // back a chip. Each index is in the list as its removal found it, with the ones removed before it
  // already gone, as one cut takes out several in a row.
  const removed_attachments = new Map<
    string,
    { attachment: ChatAttachment; index: number; turn: number }
  >();
  let removal_turn = 0;

  function removeAttachment(attachment: ChatAttachment) {
    removal_turn += 1;
    removed_attachments.set(attachment.id, {
      attachment,
      index: attachments.findIndex((candidate) => candidate.id === attachment.id),
      turn: removal_turn
    });

    onremoveattachment?.(attachment);
  }

  // One the app lists again is the app's to take away once more.
  $effect(() => {
    for (const attachment of attachments) removed_attachments.delete(attachment.id);
  });

  // Those one ⌘Z brings back go back last removed first, so each index finds the list as its
  // removal left it.
  function restoreAttachments(ids: string[]) {
    const restoring = ids
      .flatMap((id) => removed_attachments.get(id) ?? [])
      .sort((first, second) => second.turn - first.turn);

    for (const removed of restoring) {
      removed_attachments.delete(removed.attachment.id);
      onrestoreattachment?.(removed.attachment, removed.index);
    }
  }

  // The rich textarea inside joins the composer, as a chart joins its Card: it keeps the chips.
  setAttachmentLink({
    get placement() {
      return attachmentPlacement;
    },
    get attachments() {
      return attachments.map((attachment) => ({
        id: attachment.id,
        label: attachment.name ?? attachment.alt ?? "Attached image",
        iconUrl: isImageAttachment(attachment) ? attachment.url : undefined,
        icon: isImageAttachment(attachment) ? undefined : readFileLook(attachment).icon,
        isFailed: attachment.isFailed,
        failedReason: attachment.failedReason
      }));
    },
    get hoveredId() {
      return hovered_attachment_id;
    },
    set hoveredId(id) {
      hovered_attachment_id = id;
    },
    get canOpen() {
      return Boolean(onopenattachment);
    },
    open(id) {
      const attachment = findAttachment(id);

      if (attachment) onopenattachment?.(attachment);
    },
    remove(id) {
      const attachment = findAttachment(id);

      if (attachment) removeAttachment(attachment);
    },
    restore: restoreAttachments,
    isRemovedByPerson(id) {
      return removed_attachments.has(id);
    }
  });

  // A text field that takes files itself (a rich textarea with onfiles) has them first: whatever it
  // took is not added above it as well.
  function handleDragOver(event: DragEvent) {
    if (!onfiles || event.defaultPrevented || !isFileDrag(event)) return;

    event.preventDefault();

    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
  }

  function handleDrop(event: DragEvent) {
    const files = Array.from(event.dataTransfer?.files ?? []);

    if (!onfiles || event.defaultPrevented || files.length === 0) return;

    event.preventDefault();
    onfiles(files);
  }

  // Enter in the composer's field sends, so the send is marked here for the bubble it becomes and
  // the thread; a press that sends nothing leaves a mark that expires unclaimed. The field is a
  // textarea, an input or a rich textarea's editor.
  function markSendOnEnter(event: KeyboardEvent) {
    if (event.key !== "Enter" || event.shiftKey || isComposingKey(event)) return;
    if (!(event.target instanceof HTMLElement)) return;
    if (event.target.matches("textarea, input") || event.target.isContentEditable) markSend();
  }

  // Text pastes pass through to the input; only pasted files are taken.
  function handlePaste(event: ClipboardEvent) {
    if (!onfiles || event.defaultPrevented) return;

    const files = readPastedFiles(event);

    if (files.length === 0) return;

    event.preventDefault();
    onfiles(files);
  }
</script>

<!-- The field's frame: a RichTextarea's menu keeps clear of it, edge and ring. -->
<div
  data-tg-field-frame
  role="region"
  aria-label="Message composer"
  class={merge(
    "chat-composer flex flex-col overflow-hidden rounded-lg border border-gray-300 bg-background-100",
    classes
  )}
  ondragover={handleDragOver}
  ondrop={handleDrop}
  onpaste={handlePaste}
  onkeydowncapture={markSendOnEnter}
>
  <!-- Kept while empty, so the first attachment pops in as the later ones do. -->
  {#if attachmentPlacement !== "inline"}
    <ChatAttachments
      {attachments}
      size="small"
      onremove={onremoveattachment ? removeAttachment : undefined}
      onopen={onopenattachment}
      {failedMark}
      class="px-3 py-2"
    />
  {/if}
  {@render children()}
</div>

<style>
  /* Rings while its text field has focus, as a text field does; a control in it, such as an
     attachment's remove button, rings itself alone. Its 1px edge turns primary and a box-shadow
     carries the rest of --focus-ring-width just outside it: an outline would be drawn in whole
     device pixels, 1px on a 1x screen. */
  .chat-composer:has(
    :global(:is(textarea, input, [contenteditable]:not([contenteditable="false"])):focus-visible)
  ) {
    border-color: hsla(var(--primary-hsla) / 1);
    box-shadow: 0 0 0 calc(var(--focus-ring-width) - 1px) hsla(var(--primary-hsla) / 1);
  }
</style>
