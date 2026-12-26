import { getContext, setContext } from "svelte";

/**
 * One attachment as the text field draws its chip: the chip's address is the attachment's id, and
 * one that was not saved draws red with its reason.
 *
 * @typedef {{
 *   id: string;
 *   label: string;
 *   iconUrl?: string;
 *   icon?: import("svelte").Component<{ class?: string }>;
 *   isFailed?: boolean;
 *   failedReason?: string;
 * }} LinkedAttachment
 */

/**
 * A frame's attachments as the text field inside it sees them, as a ChatComposer shares them: the
 * field keeps a chip in the text for each one where the frame's placement says so, and the chip and
 * its thumbnail answer for each other on hover, open and removal, as the charts in one Card share
 * one cursor.
 *
 * `restore` puts back the attachments the person removed (their chips, or a thumbnail's remove), as
 * one ⌘Z brings their chips back; `isRemovedByPerson` says whether the person removed it, so the
 * field takes its chip out through its editing, for ⌘Z to bring back.
 *
 * @typedef {{
 *   readonly placement: "above" | "inline" | "both";
 *   readonly attachments: LinkedAttachment[];
 *   hoveredId: string | null;
 *   readonly canOpen: boolean;
 *   open: (id: string) => void;
 *   remove: (id: string) => void;
 *   restore: (ids: string[]) => void;
 *   isRemovedByPerson: (id: string) => boolean;
 * }} AttachmentLink
 */

const ATTACHMENT_LINK_KEY = Symbol("tglow-attachment-link");

/** @param {AttachmentLink} link */
export function setAttachmentLink(link) {
  setContext(ATTACHMENT_LINK_KEY, link);
}

/** @returns {AttachmentLink | null} */
export function getAttachmentLink() {
  return getContext(ATTACHMENT_LINK_KEY) ?? null;
}
