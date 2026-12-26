<script lang="ts">
  import { CircleAlert, X } from "@lucide/svelte";
  import type { Snippet } from "svelte";
  import { tick, untrack } from "svelte";
  import { Tooltip } from "../../index.js";
  import { getAttachmentLink } from "../../ui/input/attachment-link.js";
  import TitleTooltip from "../../ui/tooltip/TitleTooltip.svelte";
  import { merge } from "../../utils/css.js";
  import { motionFlip, motionScale, readMotionTiming } from "../../utils/motion.js";
  import {
    formatFileSize,
    isImageAttachment,
    readFileLook,
    splitBidiControls,
    writeBidiControls
  } from "./attachments.js";
  import type { ChatAttachment, ChatSide } from "./types.d.ts";

  type Props = {
    attachments: ChatAttachment[];
    side?: ChatSide;
    size?: "small" | "medium";
    onremove?: (attachment: ChatAttachment) => void;
    /**
     * Opens an attachment the app's own way, such as in a modal: a click or Enter on its thumbnail
     * or tile calls it, in place of its href.
     */
    onopen?: (attachment: ChatAttachment) => void;
    /** The app's own mark for a failed attachment, image or file, in place of Kit's red disc. */
    failedMark?: Snippet<[ChatAttachment]>;
    class?: string;
  };

  let {
    attachments,
    side = "start",
    size = "medium",
    onremove = undefined,
    onopen = undefined,
    failedMark = undefined,
    class: classes = ""
  }: Props = $props();

  let list_element: HTMLDivElement | undefined = $state();

  // A removed attachment leaves its place at once, so the others glide into it, and scales out
  // where it stood. The row keeps its height until it has gone, so it never fades over what is
  // below the row, such as the composer's text.
  let shown_ids: string[] = [];
  let release_timer: ReturnType<typeof setTimeout> | undefined;
  const attachment_elements = new Map<string, HTMLElement>();

  function keepElement(id: string, node: HTMLElement) {
    attachment_elements.set(id, node);

    return () => {
      if (attachment_elements.get(id) === node) attachment_elements.delete(id);
    };
  }

  // Svelte takes a leaving attachment out of the row, so the others glide into its place, but not
  // while it is still gliding itself, from a removal just before: its glide stops first, at the
  // place it was going to. Its pop-in, which fades it too, is Svelte's to turn around.
  function stopGlides(ids: string[]) {
    for (const id of ids) {
      for (const animation of attachment_elements.get(id)?.getAnimations() ?? []) {
        const frames =
          animation.effect instanceof KeyframeEffect ? animation.effect.getKeyframes() : [];

        if (!frames.some((frame) => "opacity" in frame)) animation.cancel();
      }
    }
  }

  function holdHeightWhileLeaving(ids: string[]) {
    const leaving_ids = shown_ids.filter((id) => !ids.includes(id));
    const is_removing = leaving_ids.length > 0;

    shown_ids = ids;
    stopGlides(leaving_ids);

    if (!is_removing || !list_element) return;
    if (release_timer === undefined)
      list_element.style.minHeight = `${list_element.offsetHeight}px`;

    clearTimeout(release_timer);
    release_timer = setTimeout(
      () => {
        release_timer = undefined;
        list_element?.style.removeProperty("min-height");
      },
      readMotionTiming(list_element, { duration: "quick" }).duration
    );
  }

  $effect.pre(() => {
    const ids = attachments.map((attachment) => attachment.id);

    untrack(() => holdHeightWhileLeaving(ids));
  });

  $effect(() => () => clearTimeout(release_timer));

  // A failed mark is a Tab stop. When its failure clears the mark goes, and focus on it stays with
  // its attachment, on the control that opens it or else its remove button, rather than falling to
  // the page.
  function keepFocusFromClearedMark(failed_ids: string[], shown: string[]) {
    const mark = document.activeElement?.closest<HTMLElement>("[data-chat-attachment-failed]");
    const id = mark?.dataset.chatAttachmentFailed;

    if (!mark || !id || !list_element?.contains(mark)) return;
    if (failed_ids.includes(id) || !shown.includes(id)) return;

    mark
      .closest("[data-chat-attachment]")
      ?.querySelector<HTMLElement>(
        "[data-chat-attachment-remove], [data-chat-attachment-open], a[href]"
      )
      ?.focus();
  }

  $effect.pre(() => {
    const failed_ids = attachments.filter((attachment) => attachment.isFailed).map(({ id }) => id);
    const ids = attachments.map((attachment) => attachment.id);

    untrack(() => keepFocusFromClearedMark(failed_ids, ids));
  });

  // In a composer that shows each attachment above and in the text, the thumbnail and its chip
  // answer for each other: hovering either fades the other attachments down.
  const attachment_link = getAttachmentLink();

  let is_linked = $derived(attachment_link?.placement === "both");

  function hoverAttachment(id: string | null) {
    if (!attachment_link || !is_linked) return;
    if (id === null && attachment_link.hoveredId === null) return;

    attachment_link.hoveredId = id;
  }

  // Its name with any bidirectional control written out, so the name reads as its characters stand.
  function readLabel(attachment: ChatAttachment) {
    return writeBidiControls(attachment.alt ?? attachment.name ?? "Attached image");
  }

  // Focus goes back where the person was, never to the page. Removed with the pointer, they were
  // writing: the composer's text field. Removed with a key (Enter, Space, Backspace or Delete on the
  // remove button), the next attachment's remove button, else the text field after the last one.
  // Without a text field, the next or previous remove button.
  async function removeAttachment(attachment: ChatAttachment, removed_by: "pointer" | "keyboard") {
    const index = attachments.findIndex((candidate) => candidate.id === attachment.id);
    const next = attachments[index + 1];
    const previous = attachments[index - 1];
    const field = list_element
      ?.closest(".chat-composer")
      ?.querySelector<HTMLElement>("textarea, input, [contenteditable='true']");

    onremove?.(attachment);

    await tick();

    const findRemoveButton = (candidate: ChatAttachment | undefined) =>
      candidate
        ? list_element?.querySelector<HTMLElement>(
            `[data-chat-attachment-remove="${CSS.escape(candidate.id)}"]`
          )
        : null;

    let target = field ?? findRemoveButton(next);

    if (removed_by === "keyboard") target = findRemoveButton(next) ?? field;

    (target ?? findRemoveButton(previous))?.focus();
  }

  function removeOnKey(attachment: ChatAttachment, event: KeyboardEvent) {
    if (event.key !== "Backspace" && event.key !== "Delete") return;

    event.preventDefault();
    removeAttachment(attachment, "keyboard");
  }

  function readFileDetails(attachment: ChatAttachment) {
    const look = readFileLook(attachment);
    const size_label = attachment.size === undefined ? "" : formatFileSize(attachment.size);

    return { ...look, details: [look.extension, size_label].filter(Boolean).join(" · ") };
  }

  let default_failed_reason = $derived(
    onremove ? "Not saved. Remove it and attach it again." : "Not saved."
  );

  function readFailedReason(attachment: ChatAttachment) {
    return attachment.failedReason ?? default_failed_reason;
  }
</script>

{#snippet thumbnail(attachment: ChatAttachment)}
  <img
    src={attachment.url}
    alt={attachment.isFailed ? `${readLabel(attachment)} (not saved)` : readLabel(attachment)}
    class={[
      "rounded-lg object-cover",
      size === "small" ? "h-14 w-14" : "h-20 w-20",
      attachment.isFailed
        ? "opacity-50 ring-2 ring-red-900"
        : "ring-1 ring-gray-alpha-200 transition-shadow duration-[var(--motion-duration-quick)] group-hover:ring-gray-alpha-600"
    ]}
  />
{/snippet}

{#snippet tile(attachment: ChatAttachment)}
  {@const file = readFileDetails(attachment)}
  <div
    class={[
      "flex items-center gap-2.5 overflow-hidden rounded-lg bg-background-100 pr-3 text-left",
      size === "small" ? "h-14 w-52" : "h-20 w-56",
      attachment.isFailed
        ? "ring-2 ring-red-900"
        : "ring-1 ring-gray-alpha-200 transition-shadow duration-[var(--motion-duration-quick)] group-hover:ring-gray-alpha-600"
    ]}
    data-chat-attachment-file
  >
    <div
      class={[
        "flex h-full shrink-0 items-center justify-center",
        size === "small" ? "w-14" : "w-20",
        file.tint,
        attachment.isFailed ? "opacity-50" : ""
      ]}
      aria-hidden="true"
    >
      <file.icon class={size === "small" ? "h-5 w-5" : "h-6 w-6"} strokeWidth={1.75} />
    </div>
    <div class="flex min-w-0 flex-col gap-0.5">
      <span
        class={[
          "text-sm leading-5 font-medium text-gray-1000",
          size === "small" ? "truncate" : "line-clamp-2 [overflow-wrap:anywhere]"
        ]}
      >
        <!-- Isolated, with each bidirectional control shown as a mark, so it can't reorder the name. -->
        <bdi>
          {#each splitBidiControls(attachment.alt ?? attachment.name ?? "Attached image") as part, index (index)}
            {#if "control" in part}
              <TitleTooltip text={`A ${part.control} control character`}>
                {#snippet children(tooltip)}
                  <span
                    class="mx-px rounded-xs px-0.5 font-mono text-[10px] text-red-900 ring-1 ring-red-400 ring-inset"
                    data-bidi-control
                    {@attach tooltip}>{part.control}</span
                  >
                {/snippet}
              </TitleTooltip>
            {:else}{part.text}{/if}
          {/each}
        </bdi>
      </span>
      {#if attachment.isFailed}
        <span class="text-xs leading-4 font-medium text-red-900">Not saved</span>
      {:else if file.details}
        <span class="text-xs leading-4 text-gray-900">{file.details}</span>
      {/if}
    </div>
  </div>
{/snippet}

<!-- Drawn while empty, and hidden then, so the first attachment pops in as the later ones do: a row
     made with its first item would play none of its item's transition. Its lines and items keep to
     the top: while the row holds its height for one leaving, a stretched line would stretch each
     thumbnail, and their glides would start from that stretched box. -->
<div
  bind:this={list_element}
  class={merge(
    "flex flex-wrap content-start items-start gap-2 empty:hidden",
    side === "end" ? "justify-end" : "",
    classes
  )}
  data-chat-box
>
  {#each attachments as attachment (attachment.id)}
    {@const is_image = isImageAttachment(attachment)}
    {@const hovered_id = is_linked ? (attachment_link?.hoveredId ?? null) : null}
    <!-- Only a frame for the controls inside, which are what a screen reader meets; its pointer
           and focus events only fade the other attachments. -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class={merge(
        "group relative shrink-0 rounded-lg transition-opacity duration-[var(--motion-duration-gentle)] ease-[var(--motion-ease-out)]",
        hovered_id !== null && hovered_id !== attachment.id ? "opacity-50" : ""
      )}
      transition:motionScale
      animate:motionFlip
      {@attach (node) => keepElement(attachment.id, node)}
      onpointerenter={() => hoverAttachment(attachment.id)}
      onpointerleave={() => hoverAttachment(null)}
      onfocusin={() => hoverAttachment(attachment.id)}
      onfocusout={() => hoverAttachment(null)}
      data-chat-attachment
      data-chat-attachment-dimmed={hovered_id !== null && hovered_id !== attachment.id
        ? ""
        : undefined}
    >
      {#if onopen}
        <button
          type="button"
          class="block rounded-lg focus-visible:ring-focus focus-visible:ring-primary focus-visible:outline-hidden"
          onclick={() => onopen?.(attachment)}
          data-chat-attachment-open
        >
          {#if is_image}
            {@render thumbnail(attachment)}
          {:else}
            {@render tile(attachment)}
          {/if}
        </button>
      {:else if attachment.href}
        <a
          href={attachment.href}
          target="_blank"
          rel="noopener noreferrer"
          class="block rounded-lg focus-visible:ring-focus focus-visible:ring-primary focus-visible:outline-hidden"
        >
          {#if is_image}
            {@render thumbnail(attachment)}
          {:else}
            {@render tile(attachment)}
          {/if}
        </a>
      {:else if is_image}
        {@render thumbnail(attachment)}
      {:else}
        {@render tile(attachment)}
      {/if}

      {#if attachment.isFailed}
        <!-- Kit's mark or the app's: a stop in the Tab order that reads its reason, and on a touch
               screen a tap shows it. -->
        <div class="absolute -bottom-1.5 -left-1.5" data-chat-attachment-failed={attachment.id}>
          <Tooltip label={readFailedReason(attachment)} placement="bottom">
            <button
              type="button"
              aria-label={readFailedReason(attachment)}
              class="flex rounded-full focus-visible:ring-focus focus-visible:ring-primary focus-visible:outline-hidden"
            >
              {#if failedMark}
                {@render failedMark(attachment)}
              {:else}
                <span
                  class="flex h-5 w-5 items-center justify-center rounded-full bg-red-900 text-white shadow-xs"
                >
                  <CircleAlert class="h-3 w-3" />
                </span>
              {/if}
            </button>
          </Tooltip>
        </div>
      {/if}

      {#if onremove}
        <!-- A disc on the corner, half off the image as the failed mark sits on the opposite one:
               shown on hover and on keyboard focus, and always where nothing hovers (touch). -->
        <button
          type="button"
          data-chat-attachment-remove={attachment.id}
          aria-label={`Remove ${readLabel(attachment)}`}
          class="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-gray-700 text-white opacity-0 shadow-xs ring-2 ring-background-100 transition-opacity duration-[var(--motion-duration-quick)] group-hover:opacity-100 hover:bg-gray-800 focus-visible:opacity-100 focus-visible:ring-focus focus-visible:ring-primary focus-visible:outline-hidden [@media(hover:none)]:opacity-100"
          onclick={(event) =>
            removeAttachment(attachment, event.detail === 0 ? "keyboard" : "pointer")}
          onkeydown={(event) => removeOnKey(attachment, event)}
        >
          <X class="h-3 w-3" strokeWidth={2.5} />
        </button>
      {/if}
    </div>
  {/each}
</div>
