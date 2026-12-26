<script lang="ts">
  import { FileText } from "@lucide/svelte";
  import { untrack } from "svelte";
  import type { Component } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { on } from "svelte/events";
  import { RICH_TEXT_CHIP_COLORS } from "../../utils/colors.js";
  import { merge } from "../../utils/css.js";
  import {
    joinTerminalWrappedProse,
    joinWrappedListItems,
    readParagraphKind,
    readParagraphRanges,
    readPastedParagraphs
  } from "../../utils/pasted-text.js";
  import {
    escapeRichHtml,
    findRichTrigger,
    isRichLinkIconPlated,
    isRichWebHref,
    linkRichNodes,
    matchRichInputRule,
    matchRichTypedLink,
    parseRichMarkdown,
    readRichCopiedText,
    readRichLinkIconUrls,
    readRichLinkLabel,
    readRichNodes,
    readRichVisibleText,
    renderRichHtml,
    replaceRichLinkHrefs,
    serializeRichNodes
  } from "../../utils/rich-text.js";
  import type { RichNode } from "../../utils/rich-text.js";
  import type { Color } from "../../utils/types.d.ts";
  import ChatCodeBlock from "../code/ChatCodeBlock.svelte";
  import DropdownWrapper from "../dropdown/DropdownWrapper.svelte";
  import DropdownPopover from "../dropdown/Popover.svelte";
  import { getShortcutHintWarmth } from "../shortcuts/shortcut-hint.svelte.js";
  import { getAttachmentLink } from "./attachment-link.js";
  import ChipTooltip from "./ChipTooltip.svelte";
  import { getFieldErrorDescriptionId, initFieldContext } from "./context.svelte.js";
  import FieldErrorLine from "./FieldErrorLine.svelte";
  import { isFileDrag, readPastedFiles, shortenFileName } from "./files.js";
  import { attachFormReset } from "./form-reset.js";
  import { renderIconHtml } from "./icon-html.js";

  type RichTextItem = {
    /** The app's own address for the item, saved as [label](href). */
    href: string;
    label: string;
    caption?: string;
    group?: string;
    icon?: Component<{ class?: string }>;
    iconUrl?: string;
    /** Shows the label in bold in the text, as a ticket number. */
    isBold?: boolean;
    /** What the item stands for in the plain text; its label by default. */
    text?: string;
    /** A file that was not saved: its chip turns red, with its reason on hover. */
    isFailed?: boolean;
    failedReason?: string;
  };

  type RichTextTrigger = {
    /** What opens the menu at the start of a word: "#", "@", "/", "file:" or any text. */
    trigger: string;
    /** The menu's accessible name. */
    label: string;
    /** The beginnings of the hrefs this trigger saves, which `resolve` is asked about. */
    schemes?: string[];
    search: (query: string) => RichTextItem[] | Promise<RichTextItem[]>;
    /** The item a saved href is now, looked up each time the text is shown; null shows its text. */
    resolve?: (
      href: string
    ) => RichTextItem | null | undefined | Promise<RichTextItem | null | undefined>;
    /** Where it opens: at the start of any word, or only at the start of the text. */
    openAt?: "word" | "start";
    /**
     * Lets the query hold single spaces, so "#vector search" searches both words. A space right
     * after the trigger, two in a row or a line break end it, as one space does without it. Escape
     * keeps its menu closed until the caret leaves the query, and a query with a space that matches
     * nothing closes it, so a sentence typed after the trigger reads as text.
     */
    allowSpaces?: boolean;
    /** Runs the picked item instead of inserting a chip; what was typed for it is removed. */
    onselect?: (item: RichTextItem) => void;
    /** The web address a copied item opens outside the app; null keeps its own address. */
    shareUrl?: (href: string) => string | null | undefined;
    /** The color its chips take, such as blue for people; gray by default. */
    color?: Color;
  };

  type RichTextLink = { label: string; icon?: Component<{ class?: string }>; iconUrl?: string };

  type NativeEditorProps = Omit<
    HTMLAttributes<HTMLDivElement>,
    | "id"
    | "role"
    | "class"
    | "children"
    | "contenteditable"
    | "oninput"
    | "onbeforeinput"
    | "onkeydown"
    | "onpaste"
    | "oncopy"
    | "oncut"
    | "onfocus"
    | "onblur"
  >;

  type Props = {
    id?: string;
    /** The contenteditable editor, for a page that needs it (focus, measuring, reading its text). */
    element?: HTMLDivElement;
    /** Runs before the editor's own keys; preventing the default skips them. */
    onbeforekeydown?: (event: KeyboardEvent) => void;
    /** Runs after the editor's own keys, which prevent the default for a key they used. */
    onkeydown?: (event: KeyboardEvent) => void;
    onfocus?: (event: FocusEvent) => void;
    onblur?: (event: FocusEvent) => void;
    value?: string;
    placeholder?: string;
    rows?: number;
    isDisabled?: boolean;
    error?: string;
    /** Submits the markdown under this name in a form. */
    name?: string;
    class?: string;
    "aria-label"?: string;
    triggers?: RichTextTrigger[];
    /**
     * Files pasted or dropped become chips where the caret is: the app keeps each file and answers
     * with its item (its own address, its name, an icon or a thumbnail), saved as [label](href).
     * Without it, files are left to the page.
     */
    onfiles?: (files: File[]) => RichTextItem[] | Promise<RichTextItem[]>;
    /**
     * The item a file's address is now. Every file's chip is drawn as it answers, one put in from
     * onfiles or a ChatComposer's attachments included, and drawn again in place whenever its
     * answer changes, such as a number by its place in the draft or an upload that failed. The
     * value keeps the name each file was saved under.
     */
    describeFile?: (href: string) => RichTextItem | null | undefined;
    /**
     * Opens a chip the app's own way, such as a file in a modal: a click on a file's, a reference's
     * or a link's chip calls it with its address and label.
     */
    onopenchip?: (chip: { href: string; label: string }) => void;
    /**
     * The most characters a file's chip shows of its name: a longer one keeps its start and its end
     * with the extension, joined by an ellipsis, and shows whole on hover.
     */
    fileNameLength?: number;
    /**
     * How a link shows as a chip; without it, by its address less its scheme and query, with its
     * site's favicon (the arrow where the site has none).
     */
    describeLink?: (url: string) => RichTextLink | null;
    /**
     * How a web link shows: underlined in the text's own size, as a link reads on a page, with its
     * icon before it, or as a chip. An app's own references (#, @) stay chips either way.
     */
    linkStyle?: "chip" | "underline";
    /**
     * Whether a web link shows its site's favicon, asked of the site itself at /favicon.ico, then
     * /favicon.png and /apple-touch-icon.png, with the arrow where it has none. Off, every link
     * shows the arrow and no site is asked.
     */
    showFavicons?: boolean;
    /**
     * Which site icons sit on a white plate in a dark theme, where a dark icon on a clear
     * background would not show: the dark ones (the common sites Kit knows, GitHub among them, and
     * darkFaviconHosts), every site's, or none. An icon from describeLink shows as the app gave
     * it.
     */
    faviconPlate?: "dark" | "all" | "none";
    /**
     * The app's own sites whose icon is a dark mark on a clear background, by host name (with or
     * without www.), plated as the sites Kit knows are.
     */
    darkFaviconHosts?: string[];
    /** What copying puts on the clipboard as text: what you see, or the markdown. */
    copyAs?: "visible" | "markdown";
    /**
     * Which typed or pasted text becomes a link chip: an address (https://, http:// or www.), a
     * bare domain such as google.com too, or none.
     */
    autolink?: "address" | "domain" | "none";
    /**
     * Runs on every copy, after Kit's own formats, so an app can add or replace one. Its markdown
     * is the copied markdown, items at their shared web address.
     */
    oncopy?: (copy: {
      markdown: string;
      text: string;
      html: string;
      clipboard: DataTransfer;
    }) => void;
  } & NativeEditorProps;

  const generated_id = $props.id();

  let {
    id = `rich-textarea-${generated_id}`,
    value = $bindable(""),
    placeholder = "",
    rows = 4,
    isDisabled = false,
    error = $bindable(""),
    name = undefined,
    class: classes = "",
    "aria-label": aria_label = undefined,
    triggers = [],
    describeLink = undefined,
    onfiles = undefined,
    describeFile = undefined,
    onopenchip = undefined,
    fileNameLength = 28,
    linkStyle = "underline",
    showFavicons = true,
    faviconPlate = "dark",
    darkFaviconHosts = [],
    copyAs = "visible",
    autolink = "address",
    oncopy = undefined,
    element = $bindable(),
    onbeforekeydown = undefined,
    onkeydown: consumer_onkeydown = undefined,
    onfocus = undefined,
    onblur = undefined,
    ...editor_props
  }: Props = $props();

  const initial_id = untrack(() => id);
  // Inside a ChatComposer: the composer's attachments, whose chips this text keeps.
  const attachment_link = getAttachmentLink();
  // On its own, with no Label, the control joins the Form it sits in itself.
  const ctx = initFieldContext(() => (error = ""), {
    id: initial_id,
    value,
    error,
    placeholder: untrack(() => placeholder),
    disabled: untrack(() => isDisabled),
    loading: false
  });

  ctx.id = ctx.id && !ctx.id.startsWith("elmt-") ? ctx.id : initial_id;

  $effect.pre(() => {
    ctx.value = value;
    ctx.error = error;
    ctx.disabled = isDisabled;
  });

  type Menu = {
    items: RichTextItem[];
    index: number;
    label: string;
  };

  let editor: HTMLDivElement | undefined = $state();
  let menu: Menu | null = $state(null);
  let menu_element: HTMLDivElement | undefined = $state();
  // An icon's place is kept on every row only when some row has one, so labels line up either way.
  let has_menu_icons = $derived.by(() =>
    Boolean(menu?.items.some((item) => item.icon || item.iconUrl))
  );
  // One highlight for the list, as Menu draws: it glides to the row the keys or the pointer reach,
  // and lands in place on a new list.
  let highlight_box = $state({ top: 0, height: 0 });
  let is_highlight_gliding = $state(false);
  let highlighted_menu: Menu | null = null;
  let menu_range: Range | null = null;
  // Set by ⌘⇧V (paste without formatting), which the paste itself does not tell apart.
  let is_plain_paste = false;
  let menu_trigger: RichTextTrigger | null = null;
  // What the open menu was asked for, so it can be asked again when its source changes.
  let menu_query = "";
  let search_count = 0;
  // A spaced query whose menu Escape closed: typing on in it keeps the menu closed, until the caret
  // leaves it.
  let dismissed_query: { node: Text; start: number } | null = null;
  let last_value: string | null = null;
  const initial_value = untrack(() => value);
  const menu_id = `${initial_id}-menu`;

  $effect(() => {
    const current = menu;

    if (!current || !menu_element) return;

    const option = menu_element.querySelector<HTMLElement>(`[id="${menu_id}-${current.index}"]`);

    if (!option) return;

    is_highlight_gliding = current === highlighted_menu;
    highlighted_menu = current;
    highlight_box = { top: option.offsetTop, height: option.offsetHeight };
  });

  // An item's icon, drawn once as markup, so a chip stays plain HTML through undo, copy and paste.
  // An image that fails to load gives way (see handleIconError): to the next of its addresses, then
  // a link's to the arrow.
  function renderIcon({
    icon,
    icon_url,
    next_icon_urls = [],
    icon_fallback,
    is_plated = false,
    size_class = "h-3 w-3"
  }: {
    icon?: Component<{ class?: string }>;
    icon_url?: string;
    next_icon_urls?: string[];
    icon_fallback?: "arrow";
    /** A site's icon that sits on a white plate in a dark theme. */
    is_plated?: boolean;
    size_class?: string;
  }) {
    if (icon_url) {
      const fallback = icon_fallback ? ` data-rich-icon-fallback="${icon_fallback}"` : "";
      const next = next_icon_urls.length
        ? ` data-rich-icon-next="${escapeRichHtml(next_icon_urls.join(" "))}"`
        : "";

      const plate = is_plated ? " data-rich-icon-plate" : "";
      const image = `<img src="${escapeRichHtml(icon_url)}" alt=""${fallback}${next}${plate} class="${size_class} shrink-0 self-center rounded-xs object-cover"`;

      // A link shows its arrow while its icon loads, and the icon once it has (handleIconLoad).
      if (icon_fallback === "arrow") {
        return `${LINK_ARROW_HTML.replace("<svg ", "<svg data-rich-icon-placeholder ")}${image} hidden />`;
      }

      return `${image} />`;
    }

    // A link with no icon of its own shows the arrow.
    if (!icon) return icon_fallback === "arrow" ? LINK_ARROW_HTML : "";

    return renderIconHtml(icon, { size_class });
  }

  function renderChip(
    markdown: string,
    label: string,
    options: {
      icon?: Component<{ class?: string }>;
      iconUrl?: string;
      /** Where to look for the icon next, in turn, should iconUrl fail to load. */
      nextIconUrls?: string[];
      /** Its trigger's color. */
      color?: Color;
      isBold?: boolean;
      text?: string;
      iconFallback?: "arrow";
      /** A site's icon that sits on a white plate in a dark theme. */
      isIconPlated?: boolean;
      isFailed?: boolean;
      failedReason?: string;
      /** What the chip shows when it is shorter than its label, which shows whole on hover. */
      shownLabel?: string;
      /** A file's chip, which Backspace highlights before removing. */
      isFile?: boolean;
      /** Kit put the space before it, which goes with it from the text's end. */
      isSpaced?: boolean;
      /** What a file's chip is drawn from (readFileChipLook), to draw it again on a change. */
      fileLook?: string;
    } = {}
  ) {
    const shown = escapeRichHtml(options.shownLabel ?? label);
    // A chip wider than the field shrinks to it, its name ending in an ellipsis.
    const label_html = options.isBold
      ? `<strong class="min-w-0 truncate">${shown}</strong>`
      : `<span class="min-w-0 truncate font-medium">${shown}</span>`;

    const text_attribute =
      options.text === undefined ? "" : ` data-text="${escapeRichHtml(options.text)}"`;

    // A file that was not saved turns red, its reason on hover and to a screen reader.
    const reason = escapeRichHtml(options.failedReason ?? "Not saved");
    const is_shortened = options.shownLabel !== undefined && options.shownLabel !== label;
    // A file's whole name on hover, as a narrow field can cut it short anywhere, in Kit's tooltip
    // (showChipTip) rather than the browser's, which wraps a long name.
    let tip = is_shortened || options.isFile ? escapeRichHtml(label) : "";

    if (options.isFailed) tip = is_shortened ? `${tip}: ${reason}` : reason;

    // The file's name the tip starts with, which a window too narrow for it cuts in the middle.
    const tip_name =
      options.isFile && tip.startsWith(escapeRichHtml(label)) ? escapeRichHtml(label) : "";

    const failed_attributes = `${options.isFailed ? " data-rich-failed" : ""}${tip ? ` data-rich-tip="${tip}"` : ""}${tip_name ? ` data-rich-tip-name="${tip_name}"` : ""}`;
    const file_attribute = `${options.isFile ? " data-rich-file" : ""}${options.isSpaced ? " data-rich-spaced" : ""}${options.fileLook ? ` data-rich-file-look="${options.fileLook}"` : ""}`;

    const look = options.isFailed
      ? "bg-red-100 text-red-900 ring-1 ring-inset ring-red-400"
      : RICH_TEXT_CHIP_COLORS[options.color ?? "gray"];

    const failed_html = options.isFailed
      ? `${FAILED_ICON_HTML}<span class="sr-only">, ${reason}</span>`
      : "";

    return `<span data-rich-chip contenteditable="false" data-markdown="${escapeRichHtml(markdown)}" data-label="${escapeRichHtml(label)}"${text_attribute}${failed_attributes}${file_attribute} class="${look} mx-px inline-flex max-w-full select-all items-baseline gap-1 whitespace-nowrap rounded-md px-[0.3125rem] py-px align-baseline text-xs leading-4">${renderIcon({ icon: options.icon, icon_url: options.iconUrl, next_icon_urls: options.nextIconUrls, icon_fallback: options.iconFallback, is_plated: options.isIconPlated })}${label_html}${failed_html}</span>`;
  }

  // A web link drawn as a link on a page: its icon (or the arrow) and its label at the text's own
  // size, one line under both, drawn as a border since a text underline skips the icon. Still one
  // atom, as a chip is, for the caret, copy and paste.
  function renderUnderlinedLink(
    markdown: string,
    label: string,
    options: {
      icon?: Component<{ class?: string }>;
      iconUrl?: string;
      nextIconUrls?: string[];
      isIconPlated?: boolean;
    }
  ) {
    const icon_html =
      options.icon || options.iconUrl
        ? renderIcon({
            icon: options.icon,
            icon_url: options.iconUrl,
            next_icon_urls: options.nextIconUrls,
            icon_fallback: "arrow",
            is_plated: options.isIconPlated,
            size_class: "h-3.5 w-3.5"
          })
        : LINK_ARROW_HTML;

    return `<span data-rich-chip data-rich-link contenteditable="false" data-markdown="${escapeRichHtml(markdown)}" data-label="${escapeRichHtml(label)}" class="text-gray-1000 border-gray-alpha-600 mx-px inline-flex select-all items-baseline gap-1 whitespace-nowrap border-b align-baseline leading-[1.15]">${icon_html}<span>${escapeRichHtml(label)}</span></span>`;
  }

  // A reference the app no longer finds reads as its saved text, and keeps its link in the value.
  function renderMissingReference(markdown: string, label: string) {
    return `<span data-rich-missing contenteditable="false" data-markdown="${escapeRichHtml(markdown)}" data-label="${escapeRichHtml(label)}">${escapeRichHtml(label)}</span>`;
  }

  // Whether only space comes before this place in the text.
  function isAtTextStart(node: Text, offset: number) {
    if (!editor) return false;

    const before = document.createRange();

    before.setStart(editor, 0);
    before.setEnd(node, offset);

    return readRichVisibleText(readRichNodes(before.cloneContents())).trim() === "";
  }

  // The trigger the caret is in; one that opens only at the start counts only there.
  function findTrigger(before: { node: Text; text: string }) {
    const found = findRichTrigger(before.text, triggers);

    if (!found || found.trigger.openAt !== "start" || isAtTextStart(before.node, found.start)) {
      return found;
    }

    return findRichTrigger(
      before.text,
      triggers.filter((trigger) => trigger.openAt !== "start")
    );
  }

  function findTriggerForHref(href: string) {
    return triggers.find((trigger) => trigger.schemes?.some((scheme) => href.startsWith(scheme)));
  }

  const FAILED_ICON_HTML =
    '<svg class="h-3 w-3 shrink-0 self-center" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="8" cy="8" r="6.25"/><path d="M8 4.75v3.75M8 11h.01"/></svg>';

  const LINK_ARROW_HTML =
    '<svg class="h-3 w-3 shrink-0 self-center" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M5 11 11 5M6 5h5v5"/></svg>';

  // A link: an app reference (looked up now, R3), a URL the app describes, or one shown by its address.
  function renderLink(node: Extract<RichNode, { type: "link" }>) {
    const markdown = serializeRichNodes([node]);
    const trigger = findTriggerForHref(node.href);

    if (trigger?.resolve) {
      const resolved = trigger.resolve(node.href);

      if (resolved instanceof Promise) {
        const placeholder_id = `${initial_id}-ref-${Math.random().toString(36).slice(2)}`;

        resolved.then((item) => {
          const holder = editor?.querySelector(`[data-rich-pending="${placeholder_id}"]`);

          if (!holder) return;

          holder.outerHTML = item
            ? renderChip(markdown, item.label, { ...item, color: trigger.color })
            : renderMissingReference(markdown, node.label);
        });

        return `<span data-rich-pending="${placeholder_id}">${renderChip(markdown, node.label, { color: trigger.color })}</span>`;
      }

      return resolved
        ? renderChip(markdown, resolved.label, { ...resolved, color: trigger.color })
        : renderMissingReference(markdown, node.label);
    }

    if (trigger) return renderChip(markdown, node.label, { color: trigger.color });

    // A file the app keeps: its chip as the app describes it now.
    const file = describeFileHref(node.href);

    if (file) return renderFileChip(markdown, file);

    const described = node.isBare ? describeLink?.(node.href) : null;
    const label = described?.label ?? (node.isBare ? readRichLinkLabel(node.href) : node.label);
    // The app's icon, or else the site's own favicon, looked for at each path in turn and giving way
    // to the arrow when the site has none.
    const icon = described?.icon;
    let icon_urls = described?.iconUrl ? [described.iconUrl] : [];
    // Only the site's own icon is plated: an icon the app gave shows as given.
    const is_site_icon = !icon && !icon_urls.length && showFavicons;

    if (is_site_icon) icon_urls = readRichLinkIconUrls(node.href);

    const [icon_url, ...next_icon_urls] = icon_urls;
    const is_icon_plated =
      is_site_icon && isRichLinkIconPlated(node.href, { faviconPlate, darkFaviconHosts });

    if (linkStyle === "underline") {
      return renderUnderlinedLink(markdown, label, {
        icon,
        iconUrl: icon_url,
        nextIconUrls: next_icon_urls,
        isIconPlated: is_icon_plated
      });
    }

    if (icon || icon_url) {
      return renderChip(markdown, label, {
        icon,
        iconUrl: icon_url,
        nextIconUrls: next_icon_urls,
        iconFallback: "arrow",
        isIconPlated: is_icon_plated
      });
    }

    return renderChip(markdown, label, { iconFallback: "arrow" });
  }

  // A break that ends the text draws no line of its own, so an empty last line needs one more. Its
  // markdown decides, where a break inside a mark already stands outside it.
  function renderClosingBreak(nodes: RichNode[]) {
    return serializeRichNodes(nodes).endsWith("\n") ? "<br>" : "";
  }

  // Whether nothing a person sees follows the range in the editor; an empty mark the range cut
  // through writes nothing.
  function isAtEditorEnd(range: Range) {
    if (!editor) return false;

    const rest = document.createRange();

    rest.setStart(range.endContainer, range.endOffset);
    rest.setEnd(editor, editor.childNodes.length);

    return serializeRichNodes(readRichNodes(rest.cloneContents())) === "";
  }

  function findLinkedAttachment(href: string) {
    const attachment = attachment_link?.attachments.find((candidate) => candidate.id === href);

    return attachment ? { ...attachment, href: attachment.id } : null;
  }

  // The file an address is now, as the app describes it, or as its composer attachment looks; a web
  // address is never a file.
  function describeFileHref(href: string): RichTextItem | null {
    if (isRichWebHref(href)) return null;

    return describeFile?.(href) ?? findLinkedAttachment(href);
  }

  function readChipHrefs() {
    const hrefs = new Set<string>();

    for (const chip of Array.from(
      editor?.querySelectorAll<HTMLElement>("[data-rich-chip]") ?? []
    )) {
      const [node] = parseRichMarkdown(chip.dataset.markdown ?? "");

      if (node?.type === "link") hrefs.add(node.href);
    }

    return hrefs;
  }

  // The composer's attachment chips the text held when it was last read, and every attachment that
  // has had a chip here, which never gets another once the person removes it.
  let attachment_chips_at_last_sync = new Set<string>();
  const chipped_attachment_ids = new Set<string>();
  // The attachments the person removed (a chip's Backspace or cut, a thumbnail's remove), which the
  // app then let go: a chip ⌘Z brings back asks for its attachment again, thumbnail and all, as the
  // chip and thumbnail answer for each other, and stays, never taken for one the app took away.
  const person_removed_attachment_ids = new Set<string>();

  // A chip the person removed (Backspace, a cut) removes its attachment; one the app took away, or
  // a new value drawn from outside, does not.
  function reportRemovedAttachmentChips() {
    if (!attachment_link || attachment_link.placement === "above") return;

    const present = readChipHrefs();

    for (const attachment of attachment_link.attachments) {
      if (attachment_chips_at_last_sync.has(attachment.id) && !present.has(attachment.id)) {
        person_removed_attachment_ids.add(attachment.id);
        attachment_link.remove(attachment.id);
      }
    }

    attachment_chips_at_last_sync = present;
  }

  // The chips ⌘Z or ⌘⇧Z brings back ask for their attachments again, together, so the composer
  // puts them back in the order they stood.
  function restoreUndoneAttachments() {
    if (!attachment_link || attachment_link.placement === "above") return;

    const listed = new Set(attachment_link.attachments.map((attachment) => attachment.id));
    const restored = [...readChipHrefs()].filter(
      (id) => person_removed_attachment_ids.has(id) && !listed.has(id)
    );

    if (restored.length) attachment_link.restore(restored);
  }

  function renderValue(markdown: string) {
    if (!editor) return;

    // A saved address shows as autolink reads one typed or pasted: a www. one as a link, and with
    // no autolink, a bare one as the text it is.
    const nodes = linkRichNodes(parseRichMarkdown(markdown), autolink);

    editor.innerHTML = `${renderRichHtml(nodes, { renderLink, renderPaste, renderCodeBlock })}${renderClosingBreak(nodes)}`;
    last_value = markdown;
    attachment_chips_at_last_sync = readChipHrefs();
  }

  function syncValue() {
    if (!editor) return;

    const next = serializeRichNodes(readRichNodes(editor));

    last_value = next;
    value = next;
    reportRemovedAttachmentChips();
  }

  // How far a chip's box falls short of the band the browser paints over selected text, above and
  // below: the whole line, which is the character beside the chip (sharing its line) with the
  // line's leading added evenly around it. Null when the chip has no character beside it.
  function measureSelectionReach(chip: Element) {
    const neighbor = [chip.nextSibling, chip.previousSibling].find(
      (node) => node?.nodeType === Node.TEXT_NODE && node.textContent
    );

    if (!neighbor) return null;

    const character = document.createRange();
    const length = neighbor.textContent?.length ?? 0;
    const is_after = neighbor === chip.nextSibling;

    character.setStart(neighbor, is_after ? 0 : length - 1);
    character.setEnd(neighbor, is_after ? 1 : length);

    const letter = character.getBoundingClientRect();
    const box = chip.getBoundingClientRect();
    const line_height = Number.parseFloat(getComputedStyle(editor ?? chip).lineHeight);

    if (letter.height === 0) return null;

    const half_leading = Number.isFinite(line_height) ? (line_height - letter.height) / 2 : 0;

    return {
      top: box.top - (letter.top - half_leading),
      bottom: letter.bottom + half_leading - box.bottom
    };
  }

  // A selection paints a chip whole, where the browser would paint only its label's letters, so
  // text and chips read as one band. Only attributes change, which editing never records.
  function markSelectedChips() {
    if (!editor) return;

    const selection = window.getSelection();
    const range = selection?.rangeCount && !selection.isCollapsed ? selection.getRangeAt(0) : null;
    let is_reach_measured = false;

    for (const chip of Array.from(editor.querySelectorAll("[data-rich-chip]"))) {
      const is_selected = Boolean(range?.intersectsNode(chip));

      const reach = is_selected && !is_reach_measured ? measureSelectionReach(chip) : null;

      if (reach) {
        is_reach_measured = true;
        editor.style.setProperty("--rich-selection-top", `${reach.top}px`);
        editor.style.setProperty("--rich-selection-bottom", `${reach.bottom}px`);
      }

      if (chip.hasAttribute("data-rich-selected") !== is_selected) {
        chip.toggleAttribute("data-rich-selected", is_selected);
      }
    }
  }

  // Moving the caret (a click, the arrow keys) asks again what the menu is for, or closes it.
  $effect(() => {
    function onselectionchange() {
      markSelectedChips();
      keepLastCaret();

      // Leaving a query Escape closed lets its menu open again.
      if (dismissed_query) {
        const caret = readTextBeforeCaret();
        const is_in_query =
          caret?.node === dismissed_query.node && caret.offset > dismissed_query.start;

        if (!is_in_query) dismissed_query = null;
      }

      if (!menu_range) return;

      const before = readTextBeforeCaret();
      const found = before ? findTrigger(before) : null;

      if (!before || !found) {
        closeMenu();
        return;
      }

      const is_same_query =
        menu_range.startContainer === before.node &&
        menu_range.startOffset === found.start &&
        menu_range.endOffset === before.offset;

      if (!is_same_query) updateMenu();
    }

    document.addEventListener("selectionchange", onselectionchange);

    return () => document.removeEventListener("selectionchange", onselectionchange);
  });

  // A chip's image that fails to load (a favicon a site lacks, an avatar gone) gives way: to the next
  // place its icon may be, then a link's to the arrow, an item's to no icon. A link's icon that loads
  // takes the place of the arrow it showed while loading. Load and error events do not bubble, so
  // this listens as they pass.
  $effect(() => {
    const element = editor;

    if (!element) return;

    function handleIconError(event: Event) {
      const image = event.target;

      if (!(image instanceof HTMLImageElement) || !image.closest("[data-rich-chip]")) return;

      const [next_icon_url, ...rest] = image.dataset.richIconNext?.split(" ").filter(Boolean) ?? [];

      if (next_icon_url) {
        if (rest.length) image.dataset.richIconNext = rest.join(" ");
        else delete image.dataset.richIconNext;

        image.src = next_icon_url;
        return;
      }

      const is_placeholder_shown = Boolean(
        image.previousElementSibling?.hasAttribute("data-rich-icon-placeholder")
      );

      if (image.dataset.richIconFallback === "arrow" && !is_placeholder_shown) {
        image.outerHTML = LINK_ARROW_HTML;
      } else {
        image.remove();
      }
    }

    /** @param image A link's icon, waiting hidden behind its arrow. */
    function showLoadedIcon(image: HTMLImageElement) {
      const placeholder = image.previousElementSibling;

      if (placeholder?.hasAttribute("data-rich-icon-placeholder")) placeholder.remove();

      image.hidden = false;
    }

    function handleIconLoad(event: Event) {
      const image = event.target;

      if (!(image instanceof HTMLImageElement) || !image.hidden) return;
      if (image.closest("[data-rich-chip]")) showLoadedIcon(image);
    }

    element.addEventListener("error", handleIconError, true);
    element.addEventListener("load", handleIconLoad, true);

    // Icons that loaded before this listened, from the browser's cache.
    for (const image of Array.from(element.querySelectorAll<HTMLImageElement>("img[hidden]"))) {
      if (image.complete && image.naturalWidth > 0) showLoadedIcon(image);
    }

    return () => {
      element.removeEventListener("error", handleIconError, true);
      element.removeEventListener("load", handleIconLoad, true);
    };
  });

  // A new linkStyle, favicons turned on or off, or other icons plated redraws the web links already
  // in the text, one by one in place, so the caret stays where it was and one editor never mixes
  // two looks.
  function readLinkLook() {
    return `${linkStyle}:${showFavicons}:${faviconPlate}:${darkFaviconHosts.join(" ")}`;
  }

  let drawn_link_look = untrack(readLinkLook);

  $effect(() => {
    const look = readLinkLook();

    if (!editor || look === drawn_link_look) return;

    drawn_link_look = look;
    untrack(redrawWebLinks);
  });

  function redrawWebLinks() {
    const chips = editor?.querySelectorAll<HTMLElement>("[data-rich-chip]") ?? [];

    for (const chip of Array.from(chips)) {
      const [node] = parseRichMarkdown(chip.dataset.markdown ?? "");

      if (node?.type !== "link" || findTriggerForHref(node.href)) continue;

      restyleChip(chip, renderLink(node));
    }
  }

  // What the editor marks on a chip while it is in the text, which a redraw keeps: its selection,
  // its fading and Backspace's highlight, its tooltip's anchor, and the space Kit put before it.
  const CHIP_MARKS = [
    "id",
    "data-rich-selected",
    "data-rich-dimmed",
    "data-rich-armed",
    "data-rich-spaced"
  ];

  // A chip drawn again keeps its node and takes the new one's attributes and content, so a caret
  // held on the editor beside it keeps its offset.
  function restyleChip(chip: HTMLElement, html: string) {
    const template = document.createElement("template");

    template.innerHTML = html;

    const restyled = template.content.firstElementChild;

    if (!restyled) return;

    for (const name of chip.getAttributeNames()) {
      if (!restyled.hasAttribute(name) && !CHIP_MARKS.includes(name)) chip.removeAttribute(name);
    }

    for (const name of restyled.getAttributeNames()) {
      chip.setAttribute(name, restyled.getAttribute(name) ?? "");
    }

    chip.innerHTML = restyled.innerHTML;

    // The chip under the pointer says what it says now, such as why its file failed.
    if (chip === tip_chip && chip_tip.is_showing && chip.dataset.richTip) {
      chip_tip.label = chip.dataset.richTip;
      chip_tip.name = chip.dataset.richTipName ?? "";
    }
  }

  // A value set from outside (the first, a load, a form reset) is drawn; one typed here already is.
  $effect(() => {
    const next = value;

    if (editor && next !== last_value) untrack(() => renderValue(next));
  });

  let has_kept_attachment_chips = false;

  // After the value's own drawing, which would otherwise draw over chips put in before it.
  // Each new attachment gets its chip where the caret was last, and the chip of one the app took
  // away (its thumbnail's remove, a send) goes with it.
  $effect(() => {
    if (!editor || !attachment_link || attachment_link.placement === "above") return;

    const attachments = attachment_link.attachments;

    untrack(() => keepAttachmentChips(attachments));
  });

  function returnFocus(focused: Element | null) {
    if (focused instanceof HTMLElement && focused !== document.body) {
      focused.focus({ preventScroll: true });
    } else {
      editor?.blur();
    }
  }

  function keepAttachmentChips(attachments: { id: string; label: string }[]) {
    if (!editor || !attachment_link) return;

    const is_starting = !has_kept_attachment_chips;

    has_kept_attachment_chips = true;

    const ids = new Set(attachments.map((attachment) => attachment.id));
    let is_changed = false;

    // One the app lists again is the app's to take away once more.
    for (const id of ids) person_removed_attachment_ids.delete(id);

    for (const chip of Array.from(editor.querySelectorAll<HTMLElement>("[data-rich-chip]"))) {
      const [node] = parseRichMarkdown(chip.dataset.markdown ?? "");

      if (
        node?.type !== "link" ||
        !chipped_attachment_ids.has(node.href) ||
        ids.has(node.href) ||
        person_removed_attachment_ids.has(node.href)
      ) {
        continue;
      }

      // One whose thumbnail the person removed goes as their Backspace would, for ⌘Z to bring back.
      if (attachment_link.isRemovedByPerson(node.href)) {
        person_removed_attachment_ids.add(node.href);
        removeChipUndoably(chip);
        is_changed = true;
        continue;
      }

      // With the space it came with, and the one Kit put before it at the text's end.
      const kit_space = readKitSpaceBefore(chip);
      const after = chip.nextSibling;

      if (kit_space) kit_space.node.deleteData(kit_space.offset, 1);

      if (after instanceof Text && /^[ \u00a0]/.test(after.data)) {
        after.deleteData(0, 1);

        if (!after.data) after.remove();
      }

      chip.remove();
      is_changed = true;
    }

    const present = readChipHrefs();

    for (const id of present) {
      if (ids.has(id)) chipped_attachment_ids.add(id);
    }

    const missing = attachment_link.attachments.filter(
      (attachment) => !chipped_attachment_ids.has(attachment.id)
    );

    for (const attachment of missing) chipped_attachment_ids.add(attachment.id);

    if (missing.length > 0) {
      const focused = document.activeElement;

      insertItemChips(
        missing.map((attachment) => ({ ...attachment, href: attachment.id })),
        last_caret
      );

      // The chips of the attachments it starts with (a draft brought back) go in without taking the
      // page's focus, which putting a chip in needs for a moment. One added later is the person's
      // doing (a file dropped or pasted), and the caret stays after it.
      if (is_starting && focused !== editor) returnFocus(focused);
    } else if (is_changed) {
      syncValue();
    }
  }

  // A file's chip already in the text is drawn again, in place, whenever what describeFile (or the
  // composer's attachment) answers for it changes: a number by its place in the draft, a name, a
  // thumbnail, an upload that failed. Asked again as the text changes, so chips put in or taken out
  // renumber the rest at once. An address it no longer answers for keeps the chip it has.
  $effect(() => {
    void value;

    if (!editor) return;

    const files = readChipFiles();

    untrack(() => redrawFileChips(files));
  });

  // Each chip in the text that the app answers a file for, with that file and the look it draws.
  function readChipFiles() {
    const chips = Array.from(editor?.querySelectorAll<HTMLElement>("[data-rich-chip]") ?? []);

    return chips.flatMap((chip) => {
      const [node] = parseRichMarkdown(chip.dataset.markdown ?? "");

      if (node?.type !== "link" || findTriggerForHref(node.href)) return [];

      const file = describeFileHref(node.href);

      return file ? [{ chip, file, look: readFileChipLook(file) }] : [];
    });
  }

  function redrawFileChips(files: { chip: HTMLElement; file: RichTextItem; look: string }[]) {
    for (const { chip, file, look } of files) {
      if (!chip.isConnected || chip.dataset.richFileLook === look) continue;

      restyleChip(
        chip,
        renderFileChip(chip.dataset.markdown ?? "", file, {
          is_spaced: chip.hasAttribute("data-rich-spaced")
        })
      );
    }
  }

  // With both placements, hovering an attachment fades the other attachments' chips down, as
  // their thumbnails are. Only attributes change, which editing never records.
  $effect(() => {
    if (!editor || attachment_link?.placement !== "both") return;

    const hovered_id = attachment_link.hoveredId;
    const ids = new Set(attachment_link.attachments.map((attachment) => attachment.id));

    void value;
    untrack(() => dimOtherAttachmentChips(hovered_id, ids));
  });

  function dimOtherAttachmentChips(hovered_id: string | null, ids: Set<string>) {
    for (const chip of Array.from(
      editor?.querySelectorAll<HTMLElement>("[data-rich-chip]") ?? []
    )) {
      const [node] = parseRichMarkdown(chip.dataset.markdown ?? "");
      const href = node?.type === "link" && ids.has(node.href) ? node.href : null;

      chip.toggleAttribute(
        "data-rich-dimmed",
        href !== null && hovered_id !== null && href !== hovered_id
      );
    }
  }

  // The form's reset brings back the first value, as it does for Kit's other inputs.
  function syncFormReset(input: HTMLInputElement) {
    return attachFormReset(
      input,
      () => value,
      () => (value = initial_value),
      () => (input.value = value)
    );
  }

  function readTextBeforeCaret() {
    const selection = window.getSelection();

    if (!selection?.rangeCount || !selection.isCollapsed) return null;

    const range = selection.getRangeAt(0);
    const node = range.startContainer;

    if (node.nodeType !== Node.TEXT_NODE || !editor?.contains(node)) return null;
    if (node.parentElement?.closest("[data-rich-chip], code, [data-rich-codeblock]")) return null;

    const text_node = node as Text;

    return {
      node: text_node,
      offset: range.startOffset,
      text: (text_node.textContent ?? "").slice(0, range.startOffset)
    };
  }

  // Inserts through the browser's editing, so ⌘Z undoes it, and puts the caret after it.
  // Where the caret was last in the editor, for files dropped or pasted outside it.
  let last_caret: Range | null = null;

  function keepLastCaret() {
    const selection = window.getSelection();

    if (!editor || !selection?.rangeCount) return;

    const range = selection.getRangeAt(0);

    if (editor.contains(range.startContainer)) last_caret = range.cloneRange();
  }

  // Focus coming back (Tab, or .focus() from a palette that closes) finds the caret where it was
  // left, as a textarea's does: Chromium has already put it at the text's start by then. A click
  // still puts it where it lands, after this; text drawn again from a new value has no caret to go
  // back to.
  function restoreLastCaret() {
    const selection = window.getSelection();

    if (!editor || !selection || !last_caret || !editor.contains(last_caret.startContainer)) return;

    selection.removeAllRanges();
    selection.addRange(last_caret.cloneRange());
  }

  function readEndRange() {
    const range = document.createRange();

    if (editor) range.selectNodeContents(editor);

    range.collapse(false);

    return range;
  }

  // A paste the composer marked (a log, a stack trace) is one chip, which the message it is sent in
  // shows as pasted text.
  function renderPaste(node: Extract<RichNode, { type: "paste" }>) {
    const line_count = node.text.split("\n").length;

    return renderChip(
      serializeRichNodes([node]),
      `Pasted text · ${line_count} ${line_count === 1 ? "line" : "lines"}`,
      { icon: FileText, isFile: true }
    );
  }

  // Code typed in a block of its own, its language over it; a <br> ends it so its last line, empty
  // or not, has a height.
  function renderCodeBlock(
    node: Extract<RichNode, { type: "codeblock" }>,
    { has_caret = false } = {}
  ) {
    const body = escapeRichHtml(node.text).replace(/\n/g, "<br>");

    return `<span data-rich-codeblock data-language="${escapeRichHtml(node.language)}" data-indent="${escapeRichHtml(node.indent)}" class="${CODE_BLOCK_CLASSES}">${body}${has_caret ? CARET_MARKER : ""}<br></span>`;
  }

  function renderFileChip(markdown: string, item: RichTextItem, { is_spaced = false } = {}) {
    return renderChip(markdown, item.label, {
      ...item,
      shownLabel: shortenFileName(item.label, fileNameLength),
      isFile: true,
      isSpaced: is_spaced,
      fileLook: readFileChipLook(item)
    });
  }

  // Each icon component a file's chip has drawn, by a number of its own, so a look can name it.
  const file_icon_numbers = new WeakMap<object, number>();
  let file_icon_count = 0;

  function readFileIconNumber(icon: Component<{ class?: string }> | undefined) {
    if (!icon) return 0;

    let number = file_icon_numbers.get(icon);

    if (number === undefined) {
      file_icon_count += 1;
      number = file_icon_count;
      file_icon_numbers.set(icon, number);
    }

    return number;
  }

  // Everything a file's chip is drawn from, short enough to keep on the chip: a hash, as a
  // thumbnail's address can be a whole image's data.
  function readFileChipLook(item: RichTextItem) {
    const look = JSON.stringify([
      item.label,
      item.iconUrl ?? "",
      readFileIconNumber(item.icon),
      Boolean(item.isBold),
      item.text ?? "",
      Boolean(item.isFailed),
      item.failedReason ?? "",
      fileNameLength
    ]);

    let hash = 2166136261;

    for (let index = 0; index < look.length; index += 1) {
      hash = Math.imul(hash ^ look.charCodeAt(index), 16777619);
    }

    return `${(hash >>> 0).toString(36)}${look.length.toString(36)}`;
  }

  // Files become chips where the range is, or at the end of the text once it no longer is: the app
  // keeps each file and answers with its item.
  async function insertFileChips(files: File[], range: Range | null) {
    if (!onfiles || files.length === 0) return;

    insertItemChips(await onfiles(files), range);
  }

  function insertItemChips(items: RichTextItem[], range: Range | null) {
    if (!editor || items.length === 0) return;

    const asked = range && editor.contains(range.startContainer) ? range : readEndRange();
    // Code holds only text: chips asked for in it go just after it, a block's on the line under it.
    const at = asked.startContainer;
    const code = (at instanceof Element ? at : at.parentElement)?.closest<HTMLElement>(
      "[data-rich-codeblock], code"
    );

    const is_in_code = Boolean(code && editor.contains(code));
    const place = code && is_in_code ? readRangeAfterCode(code) : asked;

    // A chip landing against a word keeps a space between them, which is Kit's: it goes with the
    // chip when the chip is removed from the text's end. One starting the line under a block has
    // no word before it.
    const before = document.createRange();

    before.setStart(editor, 0);
    before.setEnd(place.startContainer, place.startOffset);

    const is_against_word =
      !(is_in_code && isCodeBlockElement(code ?? null)) && /\S$/.test(before.toString());

    // And one after it, unless a space already follows where it goes.
    const after = document.createRange();

    after.setStart(place.endContainer, place.endOffset);
    after.setEnd(editor, editor.childNodes.length);

    const is_before_space = /^[ \u00a0]/.test(after.toString());
    // Saved under the item's own name, and drawn as the app describes the file, where it does.
    const chips = items.map((item, index) => {
      const markdown = serializeRichNodes([{ type: "link", href: item.href, label: item.label }]);

      return renderFileChip(markdown, describeFileHref(item.href) ?? item, {
        is_spaced: index === 0 && is_against_word
      });
    });

    editor.focus({ preventScroll: true });
    insertHtml(
      place,
      `${is_against_word ? " " : ""}${chips.join(" ")}${is_before_space ? "" : " "}`
    );

    syncValue();
  }

  /**
   * Puts files dropped or pasted somewhere else on the page (a question's card around it) where the
   * caret was last in the text, or at its end.
   */
  export function insertFiles(files: File[]) {
    insertFileChips(files, last_caret);
  }

  function ondragover(event: DragEvent) {
    if (!onfiles || !isFileDrag(event)) return;

    event.preventDefault();

    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
  }

  function ondrop(event: DragEvent) {
    const files = Array.from(event.dataTransfer?.files ?? []);

    if (!onfiles || files.length === 0) return;

    event.preventDefault();
    // A drop goes where the caret was left, never between the words under the pointer. A file
    // dragged in from another app leaves that app in front; the window asks for the keys back, which
    // a desktop app's own window can always do.
    window.focus();
    insertFileChips(files, last_caret);
  }

  // The caret lands where the HTML marks it (CARET_MARKER), or after it.
  function insertHtml(range: Range, html: string) {
    const selection = window.getSelection();
    const marked = html.includes(CARET_MARKER) ? html : `${html}${CARET_MARKER}`;

    selection?.removeAllRanges();
    selection?.addRange(range);
    document.execCommand("insertHTML", false, marked);

    const marker = editor?.querySelector("[data-rich-caret]");

    if (!marker) return;

    // The caret, and a chip just put in before it, come into view as typing brings them: the chip
    // reaches lower than the caret's line.
    const chip = marker.previousElementSibling;

    marker.scrollIntoView({ block: "nearest", inline: "nearest" });

    if (isChipElement(chip)) chip.scrollIntoView({ block: "nearest", inline: "nearest" });

    const after = document.createRange();

    after.setStartAfter(marker);
    after.collapse(true);
    marker.remove();
    selection?.removeAllRanges();
    selection?.addRange(after);
  }

  // Its zero-width space gives it the line's height, so scrolling it into view brings the line.
  const CARET_MARKER = "<span data-rich-caret>\u200b</span>";
  // A zero-width space after a code span, so the caret has somewhere outside it to go.
  const CODE_EXIT = "​";
  // A code block opens on a line of ``` and its language, and closes on a last line of ``` alone.
  const CODE_FENCE_OPEN = /^(`{3,})([^`\s]*)\s*$/;
  const CODE_FENCE_CLOSE = /^\s*`{3,}\s*$/;
  const CODE_BLOCK_CLASSES =
    "bg-gray-alpha-100 border-gray-alpha-300 my-1 block whitespace-pre-wrap rounded-md border px-3 py-2 font-mono text-xs leading-5 before:block before:text-[0.625rem] before:leading-4 before:text-gray-900 before:content-[attr(data-language)]";

  function readCodeBlockAtCaret() {
    return readCodeAtCaret("[data-rich-codeblock]");
  }

  function readCodeSpanAtCaret() {
    return readCodeAtCaret("code");
  }

  // The code the caret, or the selection's start, is in.
  function readCodeAtCaret(selector: string) {
    const selection = window.getSelection();

    if (!selection?.rangeCount || !editor) return null;

    const at = selection.getRangeAt(0).startContainer;
    const code = (at instanceof Element ? at : at.parentElement)?.closest<HTMLElement>(selector);

    return code && editor.contains(code) ? code : null;
  }

  // The browser's formatting the value keeps: bold, italic and struck text, and taking them off.
  const RICH_KEPT_FORMATS = ["formatBold", "formatItalic", "formatStrikeThrough", "formatRemove"];

  // Whether the selection starts, ends or takes in any code, in a span or a block.
  function isSelectionInCode() {
    const selection = window.getSelection();

    if (!selection?.rangeCount || !editor) return false;

    const range = selection.getRangeAt(0);
    const code_selector = "code, [data-rich-codeblock]";

    for (const node of [range.startContainer, range.endContainer]) {
      const code = (node instanceof Element ? node : node.parentElement)?.closest(code_selector);

      if (code && editor.contains(code)) return true;
    }

    return Array.from(editor.querySelectorAll(code_selector)).some((code) =>
      range.intersectsNode(code)
    );
  }

  // The code a block holds, as its lines.
  function readCodeBlockLines(block: HTMLElement) {
    const [node] = readRichNodes({ childNodes: [block] });

    return node?.type === "codeblock" ? node.text.split("\n") : [""];
  }

  function isCodeBlockElement(node: Node | null) {
    return node instanceof HTMLElement && node.hasAttribute("data-rich-codeblock");
  }

  type LinePosition = { container: Node; offset: number };
  type EditorLine = { text: string; start: LinePosition; end: LinePosition; after: LinePosition };

  // The editor's lines in order, with a code block between them as null: each line's text (an
  // element in it, such as a chip, as a character no fence has), where it starts and ends, and where
  // the line after it begins.
  function readEditorLines() {
    if (!editor) return [];

    const root = editor;
    const lines: (EditorLine | null)[] = [];
    let line = { text: "", start: { container: root as Node, offset: 0 } };

    function finishLine(end: LinePosition, after: LinePosition) {
      lines.push({ ...line, end, after });
    }

    for (const [index, child] of Array.from(root.childNodes).entries()) {
      if (child instanceof Text) {
        let offset = 0;

        (child.textContent ?? "").split("\n").forEach((part, part_index) => {
          if (part_index > 0) {
            finishLine({ container: child, offset: offset - 1 }, { container: child, offset });
            line = { text: "", start: { container: child, offset } };
          }

          line.text += part;
          offset += part.length + 1;
        });
      } else if (child.nodeName === "BR" || isCodeBlockElement(child)) {
        finishLine({ container: root, offset: index }, { container: root, offset: index + 1 });

        if (isCodeBlockElement(child)) lines.push(null);

        line = { text: "", start: { container: root, offset: index + 1 } };
        // An empty element, such as a deleted code block left bare, is nothing on its line.
      } else if (child.hasChildNodes()) line.text += "￼";
    }

    const end = { container: root, offset: root.childNodes.length };

    finishLine(end, end);

    return lines;
  }

  function comparePositions(first: LinePosition, second: LinePosition) {
    const range = document.createRange();

    range.setStart(first.container, first.offset);

    return range.comparePoint(second.container, second.offset) * -1;
  }

  // ``` and its language, then Enter, on a line of their own open a code block in its place, the
  // caret inside it. A fence that pairs with one already written (a ``` above it, or, below a line
  // that opens one, the ``` that closes it) makes the lines between a code block instead. The
  // fence's line break goes with it, as a block stands on lines of its own.
  function openCodeBlock({ is_typed = false } = {}) {
    const before = readTextBeforeCaret();

    if (!before || before.node.parentElement !== editor) return false;

    const lines = readEditorLines();
    const caret = { container: before.node, offset: before.offset };
    const index = lines.findIndex(
      (line) =>
        line !== null &&
        comparePositions(line.start, caret) <= 0 &&
        comparePositions(caret, line.end) <= 0
    );

    const line = lines[index];
    const fence = line?.text.replace(/\u200b/g, "").match(CODE_FENCE_OPEN);

    if (!line || !fence) return false;

    // A fence just typed takes its third backtick, with no language after it.
    const is_bare = CODE_FENCE_CLOSE.test(line.text.replace(/\u200b/g, ""));

    if (is_typed && !is_bare) return false;

    const language = fence[2];
    const opening = language ? -1 : findFenceLine(lines, index, -1);
    const closing = opening === -1 ? findFenceLine(lines, index, 1) : -1;
    const range = document.createRange();

    if (opening !== -1) {
      const opening_line = lines[opening] as EditorLine;
      const opening_fence = opening_line.text.replace(/\u200b/g, "").match(CODE_FENCE_OPEN);

      range.setStart(opening_line.start.container, opening_line.start.offset);
      range.setEnd(line.after.container, line.after.offset);
      wrapInCodeBlock({
        range,
        language: opening_fence?.[2] ?? "",
        content: readLinesBetween(lines, opening, index),
        caret: "after"
      });

      return true;
    }

    // Typed, only a closing ``` formats at once: an opening one waits for its language.
    if (is_typed) return false;

    const closing_line = lines[closing];

    if (closing_line && CODE_FENCE_CLOSE.test(closing_line.text.replace(/\u200b/g, ""))) {
      range.setStart(line.start.container, line.start.offset);
      range.setEnd(closing_line.after.container, closing_line.after.offset);
      wrapInCodeBlock({
        range,
        language,
        content: readLinesBetween(lines, index, closing),
        caret: "start"
      });

      return true;
    }

    range.setStart(line.start.container, line.start.offset);
    range.setEnd(line.after.container, line.after.offset);
    insertHtml(
      range,
      renderCodeBlock({ type: "codeblock", language, indent: "", text: "" }, { has_caret: true })
    );

    return true;
  }

  // The nearest fence line above (-1) or below (1) a line, looking no further than a code block:
  // the lines beyond one are another fence's.
  function findFenceLine(lines: (EditorLine | null)[], index: number, direction: -1 | 1) {
    for (let candidate = index + direction; lines[candidate]; candidate += direction) {
      if (lines[candidate]?.text.replace(/\u200b/g, "").match(CODE_FENCE_OPEN)) return candidate;
    }

    return -1;
  }

  // The lines between two fence lines, without either.
  function readLinesBetween(lines: (EditorLine | null)[], first: number, last: number) {
    const range = document.createRange();
    const start = (lines[first] as EditorLine).after;
    const end = (lines[last] as EditorLine).start;

    range.setStart(start.container, start.offset);
    range.setEnd(end.container, end.offset);

    return range;
  }

  // Lines between two fences become a code block of their text (a chip as it copies), the caret at
  // its start or going on after it.
  function wrapInCodeBlock({
    range,
    language,
    content,
    caret
  }: {
    range: Range;
    language: string;
    content: Range;
    caret: "start" | "after";
  }) {
    const text = readRichCopiedText(readRichNodes(content.cloneContents())).replace(/\n$/, "");
    const html = renderCodeBlock({ type: "codeblock", language, indent: "", text });

    insertHtml(
      range,
      html.replace("<span data-rich-codeblock ", "<span data-rich-codeblock-wrapped ")
    );

    const block = editor?.querySelector<HTMLElement>("[data-rich-codeblock-wrapped]");

    if (!block) return;

    block.removeAttribute("data-rich-codeblock-wrapped");
    block.setAttribute("data-rich-codeblock", "");

    if (caret === "after") {
      leaveCodeBlock(block);
      return;
    }

    const start = document.createRange();
    const selection = window.getSelection();

    start.setStart(block, 0);
    start.collapse(true);
    selection?.removeAllRanges();
    selection?.addRange(start);
  }

  // Enter in a code block adds a line; on a last line of ``` alone it closes the block, the line
  // gone and the caret going on after the block.
  function breakCodeBlockLine(block: HTMLElement) {
    if (!closeCodeBlockAtCaret(block)) insertLineBreak();
  }

  // A last line of ``` alone closes the block it is in, the line gone and the caret going on after
  // the block.
  function closeCodeBlockAtCaret(block: HTMLElement) {
    const selection = window.getSelection();

    if (!selection?.rangeCount || !selection.isCollapsed) return false;

    const range = selection.getRangeAt(0);
    const head = document.createRange();

    head.setStart(block, 0);
    head.setEnd(range.startContainer, range.startOffset);

    const lines = readCodeBlockLines(block);
    const line_index = countLineBreaks(head);

    if (line_index !== lines.length - 1 || !CODE_FENCE_CLOSE.test(lines[line_index])) return false;

    const code = lines.slice(0, line_index).join("\n");

    block.innerHTML = `${escapeRichHtml(code).replace(/\n/g, "<br>")}<br>`;
    leaveCodeBlock(block);

    return true;
  }

  // A deletion of a code block's whole text takes the block: the browser keeps its element to type
  // into, which is left bare once the deletion is done, anything left in it moved out as text. The
  // bare element stays where it was, empty, as the browser's undo puts the code back in that very
  // element: taken out of the text, the code was lost to ⌘Z.
  type DeletedCodeBlock = { block: HTMLElement; code: string };

  let deleted_code_blocks: DeletedCodeBlock[] = [];
  // Each block left bare, with the code it held and its attributes, to be the block again.
  let bare_code_blocks: (DeletedCodeBlock & { attributes: [string, string][] })[] = [];

  function readCoveredCodeBlocks(): DeletedCodeBlock[] {
    const selection = window.getSelection();

    if (!editor || !selection?.rangeCount || selection.isCollapsed) return [];

    const range = selection.getRangeAt(0);

    return Array.from(editor.querySelectorAll<HTMLElement>("[data-rich-codeblock]"))
      .filter((block) => {
        if (!range.intersectsNode(block)) return false;

        const covered = document.createRange();

        covered.selectNodeContents(block);

        if (range.compareBoundaryPoints(Range.START_TO_START, covered) > 0) {
          covered.setStart(range.startContainer, range.startOffset);
        }

        if (range.compareBoundaryPoints(Range.END_TO_END, covered) < 0) {
          covered.setEnd(range.endContainer, range.endOffset);
        }

        const holder = document.createElement("span");

        holder.setAttribute("data-rich-codeblock", "");
        holder.append(covered.cloneContents());

        return readCodeBlockLines(holder).join("\n") === readCodeBlockLines(block).join("\n");
      })
      .map((block) => ({ block, code: readCodeBlockLines(block).join("\n") }));
  }

  function unwrapDeletedCodeBlocks() {
    const blocks = deleted_code_blocks.filter(({ block }) => block.isConnected);

    deleted_code_blocks = [];

    for (const deleted of blocks) {
      const attributes = deleted.block
        .getAttributeNames()
        .map((name): [string, string] => [name, deleted.block.getAttribute(name) ?? ""]);

      bare_code_blocks.push({ ...deleted, attributes });
      bareCodeBlock(deleted.block);
    }
  }

  // A block with no look or meaning of its own, its contents moved out before it and the caret with
  // them.
  function bareCodeBlock(block: HTMLElement) {
    const parent = block.parentNode;

    if (!parent) return;

    const selection = window.getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    const index = Array.from(parent.childNodes).indexOf(block);
    const moved_count = block.childNodes.length;
    // Where a place in the block, or in its parent after it, is once its contents stand before it.
    const movePoint = (node: Node, offset: number) => {
      if (node === block) return { node: parent, offset: index + offset };
      if (node === parent && offset > index) return { node: parent, offset: offset + moved_count };

      return { node, offset };
    };

    const start = range ? movePoint(range.startContainer, range.startOffset) : null;
    const end = range ? movePoint(range.endContainer, range.endOffset) : null;

    for (const name of block.getAttributeNames()) block.removeAttribute(name);

    block.before(...Array.from(block.childNodes));

    if (!selection || !start?.node.isConnected || !end?.node.isConnected) return;

    selection.setBaseAndExtent(start.node, start.offset, end.node, end.offset);
  }

  // An undo that puts a deleted block's code back in its bare element makes it the block it was, and
  // a redo that takes the code again leaves it bare.
  function restoreDeletedCodeBlocks() {
    bare_code_blocks = bare_code_blocks.filter(({ block }) => block.isConnected);

    for (const deleted of bare_code_blocks) {
      const holder = document.createElement("span");

      holder.setAttribute("data-rich-codeblock", "");
      holder.append(...Array.from(deleted.block.childNodes, (child) => child.cloneNode(true)));

      const code = readCodeBlockLines(holder).join("\n");
      const is_bare = !isCodeBlockElement(deleted.block);

      if (is_bare && code && code === deleted.code) {
        for (const [name, value] of deleted.attributes) deleted.block.setAttribute(name, value);
      } else if (!is_bare && !code) {
        bareCodeBlock(deleted.block);
      }
    }
  }

  // The line breaks a range of a code block holds, whether in its text or <br>.
  function countLineBreaks(range: Range) {
    return (
      (range.toString().match(/\n/g)?.length ?? 0) +
      range.cloneContents().querySelectorAll("br").length
    );
  }

  // ↓ on a code block's last line, below which the block wraps it no further, and → at its end
  // step out of it below, as Tab and → leave a code span.
  function stepOutOfCodeBlock(block: HTMLElement, key: string) {
    const selection = window.getSelection();

    if (!selection?.rangeCount || !selection.isCollapsed) return false;

    const caret = selection.getRangeAt(0);
    const head = document.createRange();
    const rest = document.createRange();

    head.setStart(block, 0);
    head.setEnd(caret.startContainer, caret.startOffset);
    rest.setStart(caret.startContainer, caret.startOffset);
    rest.setEnd(block, block.childNodes.length);

    const is_last_line = countLineBreaks(head) === readCodeBlockLines(block).length - 1;

    if (!is_last_line) return false;

    if (
      key === "ArrowRight" &&
      rest
        .toString()
        .replace(/\u200b/g, "")
        .replace(/\n$/, "")
    ) {
      return false;
    }

    if (key === "ArrowDown") {
      const style = getComputedStyle(block);
      const caret_box = caret.getBoundingClientRect();
      const content_bottom = block.getBoundingClientRect().bottom - parseFloat(style.paddingBottom);
      const line_height = parseFloat(style.lineHeight) || caret_box.height;

      if (caret_box.height > 0 && content_bottom - caret_box.bottom > line_height / 2) return false;
    }

    leaveCodeBlock(block);

    return true;
  }

  // The code block the caret's line follows, when its line is the first after one, and whether the
  // caret is at that line's start (the zero-width space the block keeps after it aside).
  function readCodeBlockAboveCaret() {
    const selection = window.getSelection();

    if (!editor || !selection?.rangeCount || !selection.isCollapsed) return null;

    const { startContainer, startOffset } = selection.getRangeAt(0);
    let previous: Node | null = null;
    let is_at_line_start = true;

    if (startContainer === editor) previous = editor.childNodes[startOffset - 1] ?? null;
    else if (startContainer instanceof Text && startContainer.parentElement === editor) {
      const before = (startContainer.textContent ?? "").slice(0, startOffset);

      if (before.includes("\n")) return null;

      is_at_line_start = !before.replace(/\u200b/g, "");
      previous = startContainer.previousSibling;
    } else return null;

    for (; previous; previous = previous.previousSibling) {
      if (isCodeBlockElement(previous)) return { block: previous as HTMLElement, is_at_line_start };
      if (previous.nodeName === "BR" || (previous.textContent ?? "").includes("\n")) return null;
      if ((previous.textContent ?? "").replace(/\u200b/g, "")) is_at_line_start = false;
    }

    return null;
  }

  // The caret at the end of a code block's last line, before the break that only gives it a height.
  function placeCaretAtCodeBlockEnd(block: HTMLElement) {
    const caret = document.createRange();
    const last = block.lastChild;

    if (last?.nodeName === "BR") caret.setStartBefore(last);
    else if (last instanceof Text && (last.textContent ?? "").endsWith("\n")) {
      caret.setStart(last, last.length - 1);
    } else {
      caret.selectNodeContents(block);
      caret.collapse(false);
    }

    caret.collapse(true);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(caret);
  }

  // Backspace at the start of the line after a code block goes into the block's end, taking the
  // line when nothing is on it; ← there goes in too, taking nothing.
  function stepIntoCodeBlock(key: string) {
    const above = readCodeBlockAboveCaret();

    if (!above?.is_at_line_start) return false;
    if (key === "Backspace" && isLineAfterEmpty(above.block)) removeLineAfter(above.block);

    placeCaretAtCodeBlockEnd(above.block);

    return true;
  }

  // Whether the line after a code block holds nothing up to its break: no text and no chip.
  function isLineAfterEmpty(block: HTMLElement) {
    for (let next = block.nextSibling; next; next = next.nextSibling) {
      if (next.nodeName === "BR") return true;
      if (isEmptyElement(next)) continue;
      if (!(next instanceof Text)) return false;

      const text = (next.textContent ?? "").replace(/\u200b/g, "");

      if (text.startsWith("\n")) return true;
      if (text) return false;
    }

    return true;
  }

  // The empty line after a code block, with its break; an empty element on it stays.
  function removeLineAfter(block: HTMLElement) {
    let next = block.nextSibling;

    while (next) {
      if (next.nodeName === "BR") {
        next.remove();
        return;
      }

      if (isEmptyElement(next)) {
        next = next.nextSibling;
        continue;
      }

      if (!(next instanceof Text)) return;

      const text = next.textContent ?? "";
      const line_break = text.indexOf("\n");

      if (line_break === -1) {
        const following: ChildNode | null = next.nextSibling;

        next.remove();
        next = following;
        continue;
      }

      next.textContent = text.slice(line_break + 1);

      if (!next.textContent) next.remove();

      return;
    }
  }

  // The caret goes on after a code block, past a zero-width space kept there so it has somewhere
  // outside the block to be; a block left with no code goes.
  function leaveCodeBlock(block: HTMLElement) {
    const caret = readRangeAfterCode(block);
    const selection = window.getSelection();

    if (readCodeBlockLines(block).join("\n") === "") block.remove();

    selection?.removeAllRanges();
    selection?.addRange(caret);
  }

  // Just after code, past the zero-width space kept there (put there when it is missing): outside
  // a code span, or on the line under a code block.
  function readRangeAfterCode(code: HTMLElement) {
    let after = code.nextSibling;

    if (!(after instanceof Text) || !(after.textContent ?? "").startsWith(CODE_EXIT)) {
      after = document.createTextNode(CODE_EXIT);
      code.after(after);
    }

    const range = document.createRange();

    range.setStart(after, 1);
    range.collapse(true);

    return range;
  }

  // Backspace at a code block's start leaves its code as text on lines of its own, and takes away
  // an empty one.
  function unwrapCodeBlock(block: HTMLElement) {
    const selection = window.getSelection();

    if (!selection?.rangeCount || !selection.isCollapsed) return false;

    const head = document.createRange();

    head.setStart(block, 0);
    head.setEnd(selection.getRangeAt(0).startContainer, selection.getRangeAt(0).startOffset);

    if (head.toString().replace(/\u200b/g, "") || head.cloneContents().querySelector("br")) {
      return false;
    }

    // Its lines stay lines of their own: a line break goes between them and text on either side
    // that does not already end or start a line.
    const text = readCodeBlockLines(block).join("\n");
    const before = (block.previousSibling?.textContent ?? "").replace(/\u200b/g, "");
    const after = (block.nextSibling?.textContent ?? "").replace(/\u200b/g, "");
    const has_break_before =
      Boolean(before) && !before.endsWith("\n") && !isCodeBlockElement(block.previousSibling);

    const has_break_after =
      Boolean(text) &&
      Boolean(after) &&
      !after.startsWith("\n") &&
      !isCodeBlockElement(block.nextSibling);

    const lines = document.createTextNode(
      `${has_break_before ? "\n" : ""}${text}${has_break_after ? "\n" : ""}`
    );

    block.replaceWith(lines);

    const caret = document.createRange();

    caret.setStart(lines, has_break_before ? 1 : 0);
    caret.collapse(true);
    selection.removeAllRanges();
    selection.addRange(caret);

    return true;
  }

  function applyInputRule() {
    const before = readTextBeforeCaret();

    if (!before) return false;

    const rule = matchRichInputRule(before.text);

    if (!rule) return false;

    const range = document.createRange();

    range.setStart(before.node, before.offset - rule.length);
    range.setEnd(before.node, before.offset);

    // An address inside the mark is a link, as one typed and then a space is.
    const inner =
      rule.type === "code"
        ? escapeRichHtml(rule.text)
        : renderRichHtml(linkRichNodes([{ type: "text", text: rule.text }], autolink), {
            renderLink
          });

    const html =
      rule.type === "code" ? `<code>${inner}</code>` : `<${rule.type}>${inner}</${rule.type}>`;

    insertHtml(range, `${html}${CODE_EXIT}`);

    return true;
  }

  // A word typed between a pair of backticks (`` first, then the word inside them) becomes code as
  // it is typed, the caret staying inside to type the rest.
  function applyEnclosedCodeRule() {
    const before = readTextBeforeCaret();

    if (!before) return false;

    const opened = before.text.match(/`([^`]+)$/);
    const after = (before.node.textContent ?? "").slice(before.offset);

    if (!opened || !after.startsWith("`")) return false;

    const range = document.createRange();

    range.setStart(before.node, before.offset - opened[0].length);
    range.setEnd(before.node, before.offset + 1);
    insertHtml(range, `<code>${escapeRichHtml(opened[1])}${CARET_MARKER}</code>${CODE_EXIT}`);

    return true;
  }

  // A link typed and then a space becomes a chip, as a pasted one does.
  function applyLinkRule() {
    const before = readTextBeforeCaret();
    const link = before ? matchRichTypedLink(before.text, autolink) : null;

    if (!before || !link) return false;

    const range = document.createRange();

    range.setStart(before.node, before.offset - link.length);
    range.setEnd(before.node, before.offset);
    insertHtml(
      range,
      `${renderLink({ type: "link", href: link.href, label: link.href, isBare: true })}${escapeRichHtml(link.after)}`
    );

    return true;
  }

  // Closing also drops a search still on its way, so its answer never reopens the menu.
  function closeMenu() {
    search_count += 1;
    menu = null;
    menu_range = null;
    menu_trigger = null;
  }

  function isDismissedQuery(node: Text, start: number) {
    return dismissed_query?.node === node && dismissed_query.start === start;
  }

  async function updateMenu() {
    const before = readTextBeforeCaret();
    const found = before ? findTrigger(before) : null;
    const count = ++search_count;

    if (!before || !found || !editor) {
      dismissed_query = null;
      closeMenu();
      return;
    }

    if (dismissed_query && isDismissedQuery(before.node, found.start)) {
      closeMenu();
      return;
    }

    dismissed_query = null;

    const range = document.createRange();

    range.setStart(before.node, found.start);
    range.setEnd(before.node, before.offset);
    menu_range = range;
    menu_trigger = found.trigger;
    menu_query = found.query;

    const items = await found.trigger.search(found.query);

    // A slower search than the one typed after it never shows.
    if (count !== search_count || !editor) return;

    // Words typed on after a spaced query found nothing are text, not a search.
    if (found.trigger.allowSpaces && items.length === 0 && found.query.includes(" ")) {
      closeMenu();
      return;
    }

    menu = {
      items,
      index: 0,
      label: found.trigger.label
    };
  }

  /**
   * Asks the open # or @ menu's search again, as when its source changed (an item added, renamed or
   * gone), with no key pressed. The highlight stays on the item it was on. Without an open menu it
   * does nothing.
   */
  export async function refreshMenu() {
    const trigger = menu_trigger;

    if (!trigger) return;

    const count = ++search_count;
    const highlighted_href = menu?.items[menu.index]?.href;
    const items = await trigger.search(menu_query);

    if (count !== search_count || !editor || menu_trigger !== trigger) return;

    const kept_index = items.findIndex((item) => item.href === highlighted_href);

    menu = { items, index: Math.max(0, kept_index), label: trigger.label };
  }

  // The gap Kit's popovers keep from what they open beside, and from the window's edges.
  const MENU_GAP_PX = 8;
  const MENU_GUTTER_PX = 8;

  // Held for a shortcut, they leave a highlighted file chip highlighted.
  const MODIFIER_KEYS = new Set(["Shift", "Meta", "Control", "Alt"]);

  // The menu sits in the window, as Kit's dropdowns do, so a frame that clips its overflow (a chat
  // composer) never cuts it. It opens just above the line being typed, or below it where there is no
  // room above, shortened to the room it has, and across at the caret; on the first or last line it
  // keeps clear of the field's box, edge and ring. The box is the frame drawn around the editor
  // (data-tg-field-frame, as a ChatComposer's), or the editor's own.
  function placeMenu() {
    if (!menu_range || !menu_element || !editor) return;

    const box = (editor.closest("[data-tg-field-frame]") ?? editor).getBoundingClientRect();
    const rects = menu_range.getClientRects();
    const caret = rects[rects.length - 1] ?? box;
    // Over the lines above the one being typed; on the box's first line, above the box itself, and
    // likewise below.
    const anchor_top = caret.top - box.top < caret.height ? box.top : caret.top;
    const anchor_bottom = box.bottom - caret.bottom < caret.height ? box.bottom : caret.bottom;
    const room_above = anchor_top - MENU_GAP_PX - MENU_GUTTER_PX;
    const room_below = window.innerHeight - anchor_bottom - MENU_GAP_PX - MENU_GUTTER_PX;

    // Measured at its own height, before any room it was shortened to last time.
    menu_element.style.maxHeight = "";

    const height = menu_element.offsetHeight;
    const is_above = height <= room_above || room_above >= room_below;
    const shown_height = Math.min(height, Math.max(0, is_above ? room_above : room_below));
    const left = Math.min(
      caret.left,
      window.innerWidth - menu_element.offsetWidth - MENU_GUTTER_PX
    );

    menu_element.style.maxHeight = shown_height < height ? `${shown_height}px` : "";
    menu_element.style.left = `${Math.max(MENU_GUTTER_PX, left)}px`;
    menu_element.style.top = `${is_above ? anchor_top - MENU_GAP_PX - shown_height : anchor_bottom + MENU_GAP_PX}px`;
  }

  // Placed again for each new list, and while the page scrolls or resizes under it.
  $effect(() => {
    if (!menu || !menu_element) return;

    void menu.items;
    placeMenu();
    window.addEventListener("scroll", placeMenu, true);
    window.addEventListener("resize", placeMenu);

    return () => {
      window.removeEventListener("scroll", placeMenu, true);
      window.removeEventListener("resize", placeMenu);
    };
  });

  function pickItem(item: RichTextItem) {
    if (!menu_range || !menu_trigger) return;

    // A command runs instead of becoming a chip; what was typed for it goes, undoably.
    if (menu_trigger.onselect) {
      const { onselect } = menu_trigger;
      const selection = window.getSelection();

      selection?.removeAllRanges();
      selection?.addRange(menu_range);
      document.execCommand("delete");
      closeMenu();
      syncValue();
      onselect(item);
      return;
    }

    const markdown = serializeRichNodes([{ type: "link", href: item.href, label: item.label }]);

    insertHtml(
      menu_range,
      `${renderChip(markdown, item.label, { ...item, color: menu_trigger.color })} `
    );

    closeMenu();
    syncValue();
  }

  // A long paste's chip opens its text under it, in the block a sent message shows it in: a click
  // on the chip, or Enter once Backspace has marked it.
  let root_element: HTMLDivElement | undefined = $state();
  let opened_paste: {
    chip: HTMLElement;
    text: string;
    box: { top: number; left: number; width: number; height: number };
  } | null = $state(null);
  let is_paste_open = $state(false);
  // The chip whose paste was open as a press began: the popover closes as the press ends, and the
  // click that follows must not open it again.
  let paste_open_at_press: HTMLElement | null = null;
  // Set by the Enter that opened a paste, until the next key that isn't one of its repeats: a held
  // Enter keeps repeating, and its repeats belong to that press, never to the page's send.
  let is_paste_enter_held = false;

  // The opened paste's width when the field has room for it, read in rem as the App's --ui-scale is.
  const PASTE_PREVIEW_WIDTH_REM = 30;

  function readRootFontSize() {
    return parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  }

  function readPasteText(chip: HTMLElement) {
    const [node] = parseRichMarkdown(chip.dataset.markdown ?? "");

    return node?.type === "paste" ? node.text : null;
  }

  // The box on the chip's line the opened paste opens against: as wide as the preview, or the field
  // when that is narrower, and moved along from the chip's left edge only as far as keeps it over
  // the field, never over a sidebar or whatever sits beside it.
  function measurePasteBox(chip: HTMLElement) {
    if (!root_element) return null;

    const root_box = root_element.getBoundingClientRect();
    const box = chip.getBoundingClientRect();
    const preview_width = PASTE_PREVIEW_WIDTH_REM * readRootFontSize();
    const width = Math.min(preview_width, root_box.width);
    const left = Math.max(0, Math.min(box.left - root_box.left, root_box.width - width));

    return { top: box.top - root_box.top, left, width, height: box.height };
  }

  function openPaste(chip: HTMLElement) {
    const text = readPasteText(chip);
    const box = measurePasteBox(chip);

    if (text === null || !box) return;

    caret_at_paste_open = readEditorCaret();
    opened_paste = { chip, text, box };
    is_paste_open = true;
  }

  let is_paste_shown = $derived(opened_paste !== null);

  // An opened paste is measured again as its field resizes, such as when the window narrows under
  // it: measured once, it kept its width and ran past the field's edge.
  $effect(() => {
    const root = root_element;

    if (!root || !is_paste_shown) return;

    const observer = new ResizeObserver(() => {
      if (!opened_paste) return;

      const box = measurePasteBox(opened_paste.chip);

      if (box) opened_paste.box = box;
    });

    observer.observe(root);
    return () => observer.disconnect();
  });

  // Set by an Esc pressed inside the opened paste, such as on its Copy: once it closes, focus goes
  // back to the editor, since the popover has no trigger of its own to return it to, with the caret
  // where it was as the paste opened (after the chip when the editor had no caret then).
  let is_paste_escaped_inside = false;
  let caret_at_paste_open: Range | null = null;

  function readEditorCaret() {
    const selection = window.getSelection();

    if (document.activeElement !== editor || !selection?.rangeCount) return null;

    const range = selection.getRangeAt(0);

    return editor?.contains(range.startContainer) ? range.cloneRange() : null;
  }

  // Closed by a press outside, Esc, or the chip going (Backspace, a cut, a new value).
  $effect(() => {
    void value;

    if (opened_paste && (!is_paste_open || !opened_paste.chip.isConnected)) {
      const { chip } = opened_paste;
      const is_focus_returning = is_paste_escaped_inside;
      const caret = caret_at_paste_open;

      is_paste_open = false;
      opened_paste = null;
      is_paste_escaped_inside = false;
      caret_at_paste_open = null;

      if (!is_focus_returning || !editor) return;

      editor.focus({ preventScroll: true });

      if (caret && editor.contains(caret.startContainer) && editor.contains(caret.endContainer)) {
        window.getSelection()?.removeAllRanges();
        window.getSelection()?.addRange(caret);
      } else if (chip.isConnected) {
        placeCaretAfter(chip);
      }
    }
  });

  // At the start of the text after the node, so the caret takes the text's height. A chip that ends
  // its line has no text after it, and a caret there is drawn the line's full height, taller than
  // the text's; a zero-width space, read back as nothing as CODE_EXIT is, gives it text to stand in.
  function placeCaretAfter(node: Node) {
    let text = node.nextSibling;

    if (!(text instanceof Text)) {
      text = document.createTextNode("​");
      node.parentNode?.insertBefore(text, node.nextSibling);
    }

    const caret = document.createRange();

    caret.setStart(text, 0);
    caret.collapse(true);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(caret);
  }

  // The opened paste owns the keys that press its controls: Enter or Space on Copy or Show less
  // never also reaches a send or a question card's answer behind it, and a held one presses once.
  // Every other key goes on, the page's shortcuts (⌘K, g then a letter) with it, and Esc for the
  // popover to close it. A listener on the element itself, since a delegated onkeydown runs only
  // after the key has passed every listener an app put on the elements around the field.
  function keepPasteKeys(node: HTMLElement) {
    return on(node, "keydown", (event) => {
      is_paste_escaped_inside = event.key === "Escape";

      if (event.key !== "Enter" && event.key !== " ") return;

      event.stopPropagation();

      if (event.repeat) event.preventDefault();
    });
  }

  // On the editor itself, so an onclick or a pointer handler the page passes still runs.
  function listenToChips(node: HTMLDivElement) {
    const stop_click = on(node, "click", openClickedChip);
    const stop_down = on(node, "pointerdown", () => {
      paste_open_at_press = is_paste_open ? (opened_paste?.chip ?? null) : null;
      disarmChip();
      hideChipTip();
    });

    // A press on a paste's chip selects nothing: the chip would otherwise show selected, with the
    // line breaks around it, until the click opens it.
    const stop_mouse_down = on(node, "mousedown", (event) => {
      const chip =
        event.target instanceof Element ? event.target.closest("[data-rich-chip]") : null;

      if (chip instanceof HTMLElement && readPasteText(chip) !== null) event.preventDefault();
    });

    const stop_over = on(node, "pointerover", hoverChip);
    const stop_leave = on(node, "pointerleave", () => {
      hoverAttachmentChip(null);
      hideChipTip();
    });

    return () => {
      stop_click();
      stop_down();
      stop_mouse_down();
      stop_over();
      stop_leave();
      hideChipTip();
    };
  }

  function readEventChip(event: Event) {
    const chip = event.target instanceof Element ? event.target.closest("[data-rich-chip]") : null;

    if (!(chip instanceof HTMLElement) || !editor?.contains(chip)) return null;

    const [node] = parseRichMarkdown(chip.dataset.markdown ?? "");

    return node?.type === "link"
      ? { href: node.href, label: chip.dataset.label ?? node.label }
      : null;
  }

  function isAttachmentChip(href: string) {
    return Boolean(attachment_link?.attachments.some((attachment) => attachment.id === href));
  }

  // An attachment's chip opens as its thumbnail does, through the composer; a paste's chip opens
  // its text, or closes it again.
  function openClickedChip(event: MouseEvent) {
    const paste_chip =
      event.target instanceof Element ? event.target.closest("[data-rich-chip]") : null;

    if (paste_chip instanceof HTMLElement && readPasteText(paste_chip) !== null) {
      const was_open = paste_open_at_press === paste_chip;

      paste_open_at_press = null;

      // A look at a paste: its press selected nothing and moved no focus or caret, so the field
      // doesn't light up, and the caret is where it was while it shows and once it closes.
      if (!was_open) openPaste(paste_chip);

      return;
    }

    const chip = readEventChip(event);

    if (!chip) return;

    if (attachment_link?.canOpen && isAttachmentChip(chip.href)) attachment_link.open(chip.href);
    else onopenchip?.(chip);
  }

  function hoverChip(event: PointerEvent) {
    const chip = readEventChip(event);
    const chip_element =
      event.target instanceof Element ? event.target.closest("[data-rich-chip]") : null;

    hoverAttachmentChip(chip && isAttachmentChip(chip.href) ? chip.href : null);

    if (event.pointerType === "touch") return;

    showChipTip(
      chip_element instanceof HTMLElement && editor?.contains(chip_element) ? chip_element : null
    );
  }

  // The chip under the pointer whose whole name, or reason it failed, shows in Kit's tooltip: after
  // the wait every Kit tooltip shares on the first one, then at once while the pointer moves between
  // them. It carries the tooltip's anchor id while its tooltip shows.
  const chip_tip_anchor_id = `${initial_id}-chip-tip`;
  const hint_warmth = getShortcutHintWarmth();
  let chip_tip = $state({ label: "", name: "", is_showing: false });
  let tip_chip: HTMLElement | null = null;
  let tip_timer: ReturnType<typeof setTimeout> | undefined;

  function showChipTip(chip: HTMLElement | null) {
    if (chip === tip_chip) return;

    hideChipTip();

    const label = chip?.dataset.richTip;

    if (!chip || !label) return;

    tip_chip = chip;
    tip_timer = setTimeout(() => {
      hint_warmth.markShown();
      chip.id = chip_tip_anchor_id;
      // As the chip says it once the wait is over, should it have been drawn again meanwhile.
      chip_tip = {
        label: chip.dataset.richTip ?? label,
        name: chip.dataset.richTipName ?? "",
        is_showing: true
      };
    }, hint_warmth.resolveDelayMs(performance.now()));
  }

  function hideChipTip() {
    clearTimeout(tip_timer);

    if (!tip_chip) return;

    hint_warmth.markLeft(performance.now());

    if (tip_chip.id === chip_tip_anchor_id) tip_chip.removeAttribute("id");

    tip_chip = null;
    chip_tip.is_showing = false;
  }

  function hoverAttachmentChip(id: string | null) {
    if (attachment_link?.placement !== "both" || attachment_link.hoveredId === id) return;

    attachment_link.hoveredId = id;
  }

  function oninput(event: Event) {
    unwrapDeletedCodeBlocks();

    const input_type = event instanceof InputEvent ? event.inputType : "";

    // An undo or redo leaves the caret after what it brought back, as the typing it undoes did,
    // and formats none of it again.
    if (input_type.startsWith("history")) {
      const selection = window.getSelection();

      restoreDeletedCodeBlocks();

      if (selection?.rangeCount) selection.collapseToEnd();

      syncValue();
      restoreUndoneAttachments();
      updateMenu();
      return;
    }

    // A key the keyboard is still composing (a dead-key backtick, a syllable) is the input method's
    // until it commits, and rewriting it now leaves the committed character behind: the rules wait
    // for compositionend.
    const is_composing = event instanceof InputEvent && event.isComposing;

    if (!is_composing) unwrapCarriedStyles();
    if (!is_composing) applyTypedRules({ is_typed: input_type === "insertText" });

    syncValue();
    updateMenu();
  }

  // A line break asked for while a key is still composing (the Enter that commits a dead-key
  // backtick) waits for it to commit, so the fence it finishes is read whole.
  let is_composition_open = false;
  let is_line_break_pending = false;

  function oncompositionstart() {
    is_composition_open = true;
  }

  function oncompositionend() {
    is_composition_open = false;
    unwrapCarriedStyles();
    applyTypedRules({ is_typed: true });

    if (is_line_break_pending) {
      is_line_break_pending = false;
      breakLine();
    }

    syncValue();
    updateMenu();
  }

  // Typing where formatting was just deleted (a code span, a code block) carries its look over in
  // wrappers the browser makes, a <font> and a <span style>, which the editor never draws and its
  // value never holds: their text stays, plain.
  function unwrapCarriedStyles() {
    // A chip, and everything inside one, is the app's own markup and stays as it is: an app's
    // chip may draw with a styled span (an issue's ring), and Chromium styles the chip itself as a
    // delete merges the text beside it, which must never leave its insides as loose text.
    const wrappers = Array.from(editor?.querySelectorAll("font, span[style]") ?? []).filter(
      (wrapper) => !wrapper.closest("[data-rich-chip]")
    );

    if (wrappers.length === 0) return;

    keepCaretWhile(() => {
      for (const wrapper of wrappers) wrapper.replaceWith(...Array.from(wrapper.childNodes));
    });
  }

  // A node moved from one parent to another takes no caret along: the selection falls back to
  // where the node was. The text nodes are the same ones, so the caret goes back into them.
  function keepCaretWhile(change: () => void) {
    const selection = window.getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    const start = range ? { node: range.startContainer, offset: range.startOffset } : null;
    const end = range ? { node: range.endContainer, offset: range.endOffset } : null;

    change();

    if (!selection || !start?.node.isConnected || !end?.node.isConnected) return;

    selection.setBaseAndExtent(start.node, start.offset, end.node, end.offset);
  }

  // What was just typed may finish formatting, code between backticks, a link, or a fence.
  function applyTypedRules({ is_typed = false } = {}) {
    if (is_typed && applyCodeFenceRule()) return;
    if (!applyInputRule() && !applyEnclosedCodeRule()) applyLinkRule();
  }

  // A ``` typed as a code block's last line closes it, and one typed under a ``` line wraps the
  // lines between.
  function applyCodeFenceRule() {
    const block = readCodeBlockAtCaret();

    if (block) return closeCodeBlockAtCaret(block);

    return openCodeBlock({ is_typed: true });
  }

  // As AutocompleteTextarea: the page's before-hook, the editor's keys, then the page's own.
  function handleKeydown(event: KeyboardEvent) {
    // Tab only leaves, unless it picks from an open menu, and a modifier held alone (Shift+Tab's
    // Shift) uses nothing yet: neither makes the focus a removal left in the text a visit.
    const is_leaving = event.key === "Tab" && !menu?.items.length;

    if (!is_leaving && !MODIFIER_KEYS.has(event.key)) endFocusBorrow();

    is_plain_paste =
      (event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === "v";

    onbeforekeydown?.(event);

    if (!event.defaultPrevented) handleEditorKeys(event);

    consumer_onkeydown?.(event);
  }

  function handleEditorKeys(event: KeyboardEvent) {
    if (is_paste_enter_held) {
      if (event.key === "Enter" && event.repeat) {
        event.preventDefault();
        return;
      }

      is_paste_enter_held = false;
    }

    // Enter on a paste's chip that Backspace marked opens its text instead of breaking the line;
    // any other key unmarks it below.
    const is_plain_enter =
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.altKey &&
      !event.isComposing;

    if (is_plain_enter && armed_chip && readPasteText(armed_chip) !== null) {
      const chip = armed_chip;

      event.preventDefault();
      disarmChip();
      openPaste(chip);
      is_paste_enter_held = true;
      return;
    }

    if (event.key !== "Backspace" && event.key !== "Delete" && !MODIFIER_KEYS.has(event.key)) {
      disarmChip();
    }

    // While an input method composes, its keys finish the composition as the platform does: Enter
    // and Tab never pick from the menu.
    if (event.isComposing || event.keyCode === 229) return;

    if (menu?.items.length && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      event.preventDefault();
      menu.index =
        (menu.index + (event.key === "ArrowDown" ? 1 : -1) + menu.items.length) % menu.items.length;

      return;
    }

    // ⌘↵ and Ctrl+↵ belong to the page (send, file an issue), so only a plain Enter picks.
    const is_pick_key =
      event.key === "Tab" || (event.key === "Enter" && !event.metaKey && !event.ctrlKey);

    if (menu?.items.length && is_pick_key) {
      event.preventDefault();
      pickItem(menu.items[menu.index]);
      return;
    }

    // An open menu closes alone: the dialog or drawer around the editor stays.
    if (event.key === "Escape" && menu_range) {
      const is_menu_open = Boolean(menu);

      if (menu_trigger?.allowSpaces && menu_range.startContainer instanceof Text) {
        dismissed_query = { node: menu_range.startContainer, start: menu_range.startOffset };
      }

      closeMenu();

      if (is_menu_open) {
        event.preventDefault();
        event.stopPropagation();
      }

      return;
    }

    const code_block = readCodeBlockAtCaret();

    const key = event.key.toLowerCase();

    // ⌘B and ⌘I format here, never reaching the page, where ⌘B toggles the sidebar. Code keeps no
    // formatting, so on a selection that reaches into code they do nothing.
    if ((event.metaKey || event.ctrlKey) && (key === "b" || key === "i")) {
      event.preventDefault();
      event.stopPropagation();

      if (isSelectionInCode()) return;

      document.execCommand(key === "b" ? "bold" : "italic");
      syncValue();
      return;
    }

    const is_plain_key = !event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey;

    // At a code span's end, Tab and → step out of it to the right, even with nothing after it.
    if (is_plain_key && (event.key === "Tab" || event.key === "ArrowRight") && stepOutOfCode()) {
      event.preventDefault();
    }

    const is_step_key = event.key === "ArrowDown" || event.key === "ArrowRight";

    if (is_plain_key && is_step_key && code_block && stepOutOfCodeBlock(code_block, event.key)) {
      event.preventDefault();
      syncValue();
      return;
    }

    // Backspace just after a chip, or Delete just before one, removes it with the space typed after
    // it, so one press takes the chip rather than a space nobody sees. A file's chip is highlighted
    // first and goes on the second press, so a stray key never drops a file.
    if (is_plain_key && event.key === "Backspace" && code_block && unwrapCodeBlock(code_block)) {
      event.preventDefault();
      syncValue();
      return;
    }

    // From the line after a code block, ↑ goes to its last line, as the browser does not, and
    // Backspace or ← at that line's start go into its end.
    if (is_plain_key && !code_block && event.key === "ArrowUp") {
      const above = readCodeBlockAboveCaret();

      if (above) {
        event.preventDefault();
        placeCaretAtCodeBlockEnd(above.block);
        return;
      }
    }

    const is_step_in_key = event.key === "Backspace" || event.key === "ArrowLeft";

    if (is_plain_key && !code_block && is_step_in_key && stepIntoCodeBlock(event.key)) {
      event.preventDefault();
      syncValue();
      return;
    }

    if (is_plain_key && (event.key === "Backspace" || event.key === "Delete")) {
      const found = event.key === "Backspace" ? readChipBeforeCaret() : readChipAfterCaret();
      const is_armed = found !== null && found.chip === armed_chip;

      disarmChip();

      if (found && !is_armed && found.chip.hasAttribute("data-rich-file")) {
        event.preventDefault();
        armChip(found.chip);
      } else if (found) {
        event.preventDefault();
        removeChip(found);
        syncValue();
      }
    }
  }

  // Enter breaks the line, as Shift+Enter does, and never starts a block: a chip put in at a block's
  // end would land on a line of its own, as Chromium moves it past the block. A line break a key
  // still composing asks for reaches here rather than the keys, so a code block opens, takes its
  // line or closes here too.
  function onbeforeinput(event: InputEvent) {
    endFocusBorrow();

    // The browser's own formatting (⌘U, Safari's Format menu, the B I U bar on a phone) applies only
    // what the value keeps, and never in code: anything else would show here and be gone once sent.
    if (event.inputType.startsWith("format")) {
      if (!RICH_KEPT_FORMATS.includes(event.inputType) || isSelectionInCode()) {
        event.preventDefault();
      }

      return;
    }

    if (event.inputType.startsWith("delete")) deleted_code_blocks = readCoveredCodeBlocks();
    if (event.inputType !== "insertParagraph" && event.inputType !== "insertLineBreak") return;
    if (is_own_line_break) return;

    event.preventDefault();

    if (is_composition_open) {
      is_line_break_pending = true;
      return;
    }

    breakLine();
    syncValue();
  }

  function breakLine() {
    const code_block = readCodeBlockAtCaret();

    if (code_block) breakCodeBlockLine(code_block);
    else if (!openCodeBlock()) insertLineBreak();

    revealCaret();
  }

  // WebKit asks beforeinput about the editor's own line breaks too, which pass.
  let is_own_line_break = false;

  function insertLineBreak() {
    is_own_line_break = true;

    try {
      document.execCommand("insertLineBreak");
    } finally {
      is_own_line_break = false;
    }
  }

  // Chromium scrolls to a line break typed, never to one a script makes, as each one here is: in an
  // editor that scrolls (a composer's max-h), the line the caret goes on to comes into view as a
  // letter typed on it would bring it.
  function revealCaret() {
    const caret_box = readCaretBox();

    if (!editor || !caret_box) return;

    const view_top = editor.getBoundingClientRect().top + editor.clientTop;
    const view_bottom = view_top + editor.clientHeight;

    if (caret_box.bottom > view_bottom) editor.scrollTop += caret_box.bottom - view_bottom;
    else if (caret_box.top < view_top) editor.scrollTop -= view_top - caret_box.top;
  }

  // On an empty line the caret has no box of its own; the line break after it, a "\n" or a <br>,
  // which ends the line, has one.
  function readCaretBox() {
    const selection = window.getSelection();

    if (!editor || !selection?.rangeCount) return null;

    const caret = selection.getRangeAt(0);
    const caret_box = caret.getBoundingClientRect();

    if (caret_box.height > 0) return caret_box;

    const { endContainer, endOffset } = caret;
    const line_break = document.createRange();

    if (endContainer instanceof Text && endContainer.data[endOffset] === "\n") {
      line_break.setStart(endContainer, endOffset);
      line_break.setEnd(endContainer, endOffset + 1);
    } else if (endContainer.childNodes[endOffset]?.nodeName === "BR") {
      line_break.selectNode(endContainer.childNodes[endOffset]);
    } else {
      return null;
    }

    return line_break.getBoundingClientRect();
  }

  // The chip just after the caret, and where the space typed after it ends when there is one.
  function readChipAfterCaret() {
    const selection = window.getSelection();

    if (!selection?.rangeCount || !selection.isCollapsed || !editor) return null;

    const { startContainer, startOffset } = selection.getRangeAt(0);
    let chip: Node | null = null;

    if (startContainer instanceof Text) {
      if (startContainer.data.slice(startOffset).replace(/\u200b/g, "")) return null;

      chip = startContainer.nextSibling;
    } else {
      chip = startContainer.childNodes[startOffset] ?? null;
    }

    // Past the empty text nodes editing leaves behind, and empty elements.
    while ((chip instanceof Text && !chip.data) || isEmptyElement(chip)) chip = chip.nextSibling;

    if (!isChipElement(chip) || !editor.contains(chip)) return null;

    const after = chip.nextSibling;
    const end =
      after instanceof Text && /^[ \u00a0]/.test(after.data) ? { node: after, offset: 1 } : null;

    return { chip, end };
  }

  // The space Kit put before a chip (data-rich-spaced) when nothing but space follows the chip: it
  // goes with the chip, while a space the person typed stays.
  function readKitSpaceBefore(chip: HTMLElement) {
    if (!editor || !chip.hasAttribute("data-rich-spaced")) return null;

    const rest = document.createRange();

    rest.setStartAfter(chip);
    rest.setEnd(editor, editor.childNodes.length);

    if (
      rest
        .toString()
        .replace(/\u200b/g, "")
        .trim()
    )
      return null;

    const before = chip.previousSibling;

    if (!(before instanceof Text) || !/[ \u00a0]$/.test(before.data)) return null;

    return { node: before, offset: before.length - 1 };
  }

  function isChipElement(node: Node | null): node is HTMLElement {
    return node instanceof HTMLElement && node.hasAttribute("data-rich-chip");
  }

  // An element with nothing in it, such as a deleted code block left bare: it draws nothing and
  // holds no place for the caret, so the keys look past it.
  function isEmptyElement(node: Node | null): node is HTMLElement {
    return (
      node instanceof HTMLElement &&
      !node.hasChildNodes() &&
      node.nodeName !== "BR" &&
      node.nodeName !== "IMG"
    );
  }

  // The chip just before the caret, and where the space typed after it ends when there is one.
  function readChipBeforeCaret() {
    const selection = window.getSelection();

    if (!selection?.rangeCount || !selection.isCollapsed || !editor) return null;

    const { startContainer, startOffset } = selection.getRangeAt(0);
    let node: Node | null = startContainer;
    let offset = startOffset;

    // A caret between nodes stands after the node before it.
    if (!(node instanceof Text)) {
      node = startContainer.childNodes[startOffset - 1] ?? null;
      offset = node instanceof Text ? node.length : 0;
    }

    // Past the empty text nodes editing leaves behind, and empty elements: from one of those, onto
    // whatever is before it.
    while (isEmptyElement(node) || (node instanceof Text && offset === 0)) {
      const previous: Node | null = node.previousSibling;

      if (node instanceof Text && !(previous instanceof Text) && !isEmptyElement(previous)) break;

      node = previous;
      offset = previous instanceof Text ? previous.length : 0;
    }

    if (!node || !editor.contains(node)) return null;
    if (isChipElement(node)) return { chip: node, end: null };
    if (!(node instanceof Text) || !isChipElement(node.previousSibling)) return null;

    // A zero-width space only gives the caret somewhere to stand, so it sits after the chip still.
    const before = node.data.slice(0, offset).replace(/​/g, "");

    if (before === "") return { chip: node.previousSibling, end: null };
    if (before === " " || before === "\u00a0") {
      return { chip: node.previousSibling, end: { node, offset } };
    }

    return null;
  }

  function removeChip({
    chip,
    end
  }: {
    chip: HTMLElement;
    end: { node: Text; offset: number } | null;
  }) {
    const selection = window.getSelection();

    if (!selection) return;

    const range = document.createRange();
    const kit_space = readKitSpaceBefore(chip);

    if (kit_space) range.setStart(kit_space.node, kit_space.offset);
    else range.setStartBefore(chip);

    if (end) range.setEnd(end.node, end.offset);
    else range.setEndAfter(chip);

    selection.removeAllRanges();
    selection.addRange(range);
    // Through the editing commands, so ⌘Z brings it back.
    document.execCommand("delete");
  }

  // A chip removed from outside the text (its thumbnail's remove) borrows focus for the editing
  // commands, which edit only the focused text. The page hears neither that focus nor the blur that
  // ends it, so its onfocus and onblur stay in pairs and never fire for a removal.
  let is_focus_borrowed = false;
  let borrowed_focus_event: FocusEvent | null = null;

  // Focus a removal left in the text (removed with the pointer, the person writes on) becomes their
  // visit once they use the text, by a key, a click or an input there: the page hears it start then,
  // and end as they leave.
  function endFocusBorrow() {
    if (!is_focus_borrowed || document.activeElement !== editor) return;

    const event = borrowed_focus_event ?? new FocusEvent("focus");

    is_focus_borrowed = false;
    borrowed_focus_event = null;
    onfocus?.(event);
  }

  function listenForVisit(node: HTMLElement) {
    node.addEventListener("pointerdown", endFocusBorrow, true);

    return () => node.removeEventListener("pointerdown", endFocusBorrow, true);
  }

  // Through the editing commands, which edit only the focused text, with the space typed after it;
  // the caret stays where the person was writing.
  function removeChipUndoably(chip: HTMLElement) {
    if (!editor) return;

    if (document.activeElement !== editor) is_focus_borrowed = true;

    editor.focus({ preventScroll: true });

    // A field that can't take focus (hidden, switched off) borrowed nothing.
    if (document.activeElement !== editor) is_focus_borrowed = false;

    const selection = window.getSelection();
    const caret = selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
    const after = chip.nextSibling;

    removeChip({
      chip,
      end: after instanceof Text && /^[  ]/.test(after.data) ? { node: after, offset: 1 } : null
    });

    if (!selection || !caret || !editor.contains(caret.startContainer)) return;

    selection.removeAllRanges();
    selection.addRange(caret);
  }

  // The file chip the next Backspace removes. With both placements, its attachment's pair stands out
  // as on hover.
  let armed_chip: HTMLElement | null = null;

  function readChipHref(chip: HTMLElement) {
    const [node] = parseRichMarkdown(chip.dataset.markdown ?? "");

    return node?.type === "link" ? node.href : null;
  }

  function armChip(chip: HTMLElement) {
    const href = readChipHref(chip);

    armed_chip = chip;
    chip.setAttribute("data-rich-armed", "");

    if (href && isAttachmentChip(href)) hoverAttachmentChip(href);
  }

  function disarmChip() {
    if (!armed_chip) return;

    const href = readChipHref(armed_chip);

    armed_chip.removeAttribute("data-rich-armed");
    armed_chip = null;

    if (href && attachment_link?.hoveredId === href) hoverAttachmentChip(null);
  }

  function stepOutOfCode() {
    const selection = window.getSelection();

    if (!selection?.rangeCount || !selection.isCollapsed || !editor) return false;

    const range = selection.getRangeAt(0);
    const at = range.startContainer;
    const code = (at instanceof Element ? at : at.parentElement)?.closest("code");

    if (!code || !editor.contains(code)) return false;

    // Only at its end: nothing of the code is left after the caret.
    const rest = document.createRange();

    rest.setStart(range.startContainer, range.startOffset);
    rest.setEnd(code, code.childNodes.length);

    if (rest.toString() !== "") return false;

    // Past the zero-width space a code span keeps after it, so what is typed next is plain text.
    let after = code.nextSibling;

    if (!(after instanceof Text)) {
      after = document.createTextNode(CODE_EXIT);
      code.after(after);
    }

    const caret = document.createRange();

    caret.setStart(after, (after.textContent ?? "").startsWith(CODE_EXIT) ? 1 : 0);
    caret.collapse(true);
    selection.removeAllRanges();
    selection.addRange(caret);

    return true;
  }

  // A copy from a rich textarea comes back with its formatting and chips. Other text is read as
  // markdown, as typing it would be: **now** turns bold, and an app's [label](address) its chip.
  // ⌘⇧V pastes the text as it is. Web addresses become chips as autolink allows.
  function onpaste(event: ClipboardEvent) {
    const files = readPastedFiles(event);

    if (onfiles && files.length > 0) {
      const selection = window.getSelection();

      event.preventDefault();
      insertFileChips(files, selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : null);
      return;
    }

    const html = event.clipboardData?.getData("text/html") ?? "";
    const text = (event.clipboardData?.getData("text/plain") ?? "").replace(/\r\n?/g, "\n");

    // Files with no text of their own are left to the page, such as a composer that shows them above
    // the text.
    if (files.length > 0 && !text) return;

    const selection = window.getSelection();
    const is_plain = is_plain_paste;

    is_plain_paste = false;
    event.preventDefault();

    if (!selection?.rangeCount) return;

    if (readCodeBlockAtCaret()) {
      insertHtml(selection.getRangeAt(0), escapeRichHtml(text).replace(/\n/g, "<br>"));
      syncValue();
      return;
    }

    // In a code span a paste is its text, typed in where the caret is, as typing there stays in the
    // code (inserted as HTML, it lands after the span); its line breaks are spaces, as markdown reads
    // a code span's.
    if (readCodeSpanAtCaret()) {
      document.execCommand("insertText", false, text.replace(/\n+/g, " "));
      syncValue();
      return;
    }

    let nodes: RichNode[] = [];

    if (!is_plain && (html.includes("data-rich-copy") || html.includes("data-markdown"))) {
      const template = document.createElement("template");

      template.innerHTML = html;
      nodes = readRichNodes(template.content);
    } else if (is_plain) {
      text.split("\n").forEach((line, index) => {
        if (index) nodes.push({ type: "break" });
        if (line) nodes.push({ type: "text", text: line });
      });
    } else {
      nodes = readPastedNodes(text);
    }

    nodes = linkRichNodes(nodes, autolink);

    const range = selection.getRangeAt(0);
    const closing_break = isAtEditorEnd(range) ? renderClosingBreak(nodes) : "";

    insertHtml(
      range,
      `${renderRichHtml(nodes, { renderLink, renderPaste, renderCodeBlock })}${closing_break}`
    );

    syncValue();
  }

  // Pasted text read by its paragraphs, as a message reads them: what reads as pasted (a log, a
  // stack trace, its neighbouring paragraphs of loose lines with it) is one marked paste the message
  // shows as pasted, and ⌘⇧V pastes it as text; prose is markdown, a terminal's wrapping undone, so a
  // note copied out of a terminal reads as written.
  function readPastedNodes(text: string) {
    const trailing = text.match(/(?:\n[ \t]*)*$/)?.[0] ?? "";
    const body = text.slice(0, text.length - trailing.length);
    const paragraphs = readParagraphRanges(body);
    const paragraph_lines = paragraphs.map(({ start, end }) =>
      joinTerminalWrappedProse(body.slice(start, end).split("\n"))
    );

    const is_pasted = readPastedParagraphs(
      paragraph_lines.map((lines) => readParagraphKind(joinWrappedListItems(lines)))
    );

    const nodes: RichNode[] = [];

    paragraphs.forEach((paragraph, index) => {
      // A paste runs on through the pasted paragraphs after it, the blank lines between kept.
      if (is_pasted[index] && is_pasted[index - 1]) return;

      const previous = nodes[nodes.length - 1];

      // A blank line between paragraphs, where a paste, on lines of its own, brings one of its own.
      if (index > 0) nodes.push({ type: "break" });
      if (index > 0 && !is_pasted[index] && previous?.type !== "paste") {
        nodes.push({ type: "break" });
      }

      if (!is_pasted[index]) {
        nodes.push(...parseRichMarkdown(paragraph_lines[index].join("\n")));
        return;
      }

      let last = index;

      while (is_pasted[last + 1]) last += 1;

      nodes.push({ type: "paste", text: body.slice(paragraph.start, paragraphs[last].end) });
    });

    // Typing goes on after a paste that ends the text pasted; line breaks it ended on are kept.
    if (nodes[nodes.length - 1]?.type === "paste") nodes.push({ type: "text", text: " " });

    const trailing_break_count = trailing.match(/\n/g)?.length ?? 0;

    for (let count = 0; count < trailing_break_count; count += 1) nodes.push({ type: "break" });

    return nodes;
  }

  function readShareHref(href: string) {
    return findTriggerForHref(href)?.shareUrl?.(href) ?? href;
  }

  const COPIED_MARK_TAGS = new Set(["STRONG", "B", "EM", "I", "S", "STRIKE", "DEL"]);

  function readSelection() {
    const selection = window.getSelection();

    if (!selection?.rangeCount || selection.isCollapsed) return null;

    const range = selection.getRangeAt(0);
    const holder = document.createElement("div");

    holder.append(range.cloneContents());

    // A selection wholly inside bold, italics or strikethrough keeps it, as the browser's own copy
    // does: the clone holds only what is inside them.
    for (
      let node: Node | null = range.commonAncestorContainer;
      node && node !== editor;
      node = node.parentNode
    ) {
      if (!(node instanceof HTMLElement) || !COPIED_MARK_TAGS.has(node.tagName)) continue;

      const mark = node.cloneNode(false) as HTMLElement;

      mark.append(...Array.from(holder.childNodes));
      holder.append(mark);
    }

    const nodes = readRichNodes(holder);
    // A copied item links to its web address outside the app; one with none copies as its name,
    // since a link to the app's own address goes nowhere outside it. The chip's own markdown goes
    // along either way, so a paste back into a rich textarea brings the chip back.
    const html = renderRichHtml(nodes, {
      renderLink: (node) => {
        const href = readShareHref(node.href);
        const markdown = escapeRichHtml(serializeRichNodes([node]));
        const label = escapeRichHtml(node.shownLabel ?? node.label);

        return isRichWebHref(href)
          ? `<a href="${escapeRichHtml(href)}" data-markdown="${markdown}">${label}</a>`
          : `<span data-markdown="${markdown}">${label}</span>`;
      },
      // Pasted text and code copy as blocks of their own, and paste back into a rich textarea as
      // they were.
      renderPaste: (node) =>
        `<pre data-markdown="${escapeRichHtml(serializeRichNodes([node]))}">${escapeRichHtml(node.text)}</pre>`,
      renderCodeBlock: (node) =>
        `<pre data-markdown="${escapeRichHtml(serializeRichNodes([node]))}">${escapeRichHtml(node.text)}</pre>`
    });

    // The marker brings formatting back on a paste into a rich textarea, chips or none.
    return {
      markdown: serializeRichNodes(replaceRichLinkHrefs(nodes, readShareHref)),
      text: readRichCopiedText(nodes),
      html: `<span data-rich-copy>${html}${renderClosingBreak(nodes)}</span>`
    };
  }

  function oncopyevent(event: ClipboardEvent) {
    const copied = readSelection();

    if (!copied || !event.clipboardData) return;

    event.preventDefault();
    event.clipboardData.setData(
      "text/plain",
      copyAs === "markdown" ? copied.markdown : copied.text
    );

    event.clipboardData.setData("text/html", copied.html);
    oncopy?.({ ...copied, clipboard: event.clipboardData });
  }

  function oncut(event: ClipboardEvent) {
    oncopyevent(event);

    if (!event.defaultPrevented) return;

    deleted_code_blocks = readCoveredCodeBlocks();
    document.execCommand("delete");
    unwrapDeletedCodeBlocks();
    syncValue();
  }
</script>

<FieldErrorLine>
  <!-- The label's gap is the frame's, so the editor and its placeholder are placed from one edge: on
     the editor, its margin would fall through the frame, and the placeholder would sit below it. -->
  <div
    bind:this={root_element}
    class="relative w-full"
    class:mt-2={ctx?.label || ctx?.custom_label}
  >
    <div
      {...editor_props}
      bind:this={editor}
      {@attach listenToChips}
      {@attach listenForVisit}
      {@attach (node) => {
        element = node;

        return () => {
          if (element === node) element = undefined;
        };
      }}
      id={ctx.id}
      role="textbox"
      tabindex={isDisabled ? -1 : 0}
      aria-multiline="true"
      aria-label={ctx.label || aria_label || placeholder || undefined}
      aria-disabled={isDisabled ? "true" : undefined}
      aria-invalid={ctx.error ? "true" : "false"}
      aria-describedby={getFieldErrorDescriptionId(ctx)}
      aria-autocomplete={triggers.length ? "list" : undefined}
      aria-haspopup={triggers.length ? "listbox" : undefined}
      aria-controls={menu ? menu_id : undefined}
      aria-activedescendant={menu?.items.length ? `${menu_id}-${menu.index}` : undefined}
      contenteditable={isDisabled ? "false" : "true"}
      style:min-height={`calc(${rows} * var(--chat-line-height) + 1rem)`}
      data-rich-chips-open={onopenchip || attachment_link?.canOpen ? "" : undefined}
      class={merge(
        "rich-editor block w-full rounded-md bg-gray-100 px-3 py-2 text-sm leading-[var(--chat-line-height)] break-words whitespace-pre-wrap text-gray-1000 shadow-xs ring-1 ring-gray-400 ring-inset focus:outline-hidden focus-visible:ring-focus focus-visible:ring-primary focus-visible:ring-inset",
        isDisabled ? "cursor-not-allowed text-gray-800" : "",
        ctx.error && "ring-red-800",
        classes
      )}
      {oninput}
      {onbeforeinput}
      {oncompositionstart}
      {oncompositionend}
      onkeydown={handleKeydown}
      {onpaste}
      {ondragover}
      {ondrop}
      oncopy={oncopyevent}
      {oncut}
      onfocus={(event) => {
        restoreLastCaret();

        if (is_focus_borrowed) borrowed_focus_event = event;
        else onfocus?.(event);
      }}
      onblur={(event) => {
        // Where the caret is as focus leaves: the selectionchange of a move made in the same task
        // comes only once focus has gone, too late to say where it went.
        keepLastCaret();

        if (is_focus_borrowed) {
          is_focus_borrowed = false;
          borrowed_focus_event = null;
        } else {
          onblur?.(event);
        }

        disarmChip();
        setTimeout(closeMenu, 150);
      }}
    ></div>

    {#if !value && placeholder}
      <span
        class="pointer-events-none absolute top-2 left-3 text-sm leading-[var(--chat-line-height)] text-gray-800"
        >{placeholder}</span
      >
    {/if}

    <input type="hidden" {name} {value} disabled={isDisabled} {@attach syncFormReset} />

    {#if opened_paste}
      <!-- A box on the chip's line, as wide as the popover and within the field, which the popover
    opens against; the chip itself sits in the text. -->
      <div
        class="pointer-events-none absolute"
        style:top={`${opened_paste.box.top}px`}
        style:left={`${opened_paste.box.left}px`}
        style:width={`${opened_paste.box.width}px`}
        style:height={`${opened_paste.box.height}px`}
      >
        <DropdownWrapper class="h-full w-full">
          <!-- Its chip sits in the editor, which takes focus back as it closes, even when the chip's
        click left the editor unfocused. -->
          <DropdownPopover
            bind:isOpen={is_paste_open}
            opener={editor}
            role="dialog"
            aria-label="Pasted text"
            horizontalAlign="left"
            width={`${opened_paste.box.width}px`}
            class="pointer-events-auto cursor-auto p-0"
            data-rich-paste-popover
            {@attach keepPasteKeys}
          >
            <!-- The popover is the block's frame, so the block draws none of its own. -->
            <div class="w-full" data-rich-paste-preview>
              <ChatCodeBlock text={opened_paste.text} isPasted open class="rounded-none ring-0" />
            </div>
          </DropdownPopover>
        </DropdownWrapper>
      </div>
    {/if}

    {#if menu}
      <div
        id={menu_id}
        role="listbox"
        aria-label={menu.label}
        bind:this={menu_element}
        class="fixed isolate z-50 max-h-72 w-72 max-w-[calc(100vw-0.5rem)] overflow-y-auto rounded-lg bg-background-100 p-1 shadow-lg ring-1 ring-gray-400"
      >
        {#if menu.items.length}
          <div
            aria-hidden="true"
            data-tg-rich-menu-highlight
            class={[
              "pointer-events-none absolute inset-x-1 top-0 -z-10 rounded-md bg-hover",
              { "is-gliding": is_highlight_gliding }
            ]}
            style:transform="translateY({highlight_box.top}px)"
            style:height="{highlight_box.height}px"
          ></div>
        {/if}
        {#each menu.items as item, index (item.href)}
          {#if item.group && item.group !== menu.items[index - 1]?.group}
            <p class="px-2 pt-2 pb-1 text-xs font-medium text-gray-700">{item.group}</p>
          {/if}
          <button
            type="button"
            id={`${menu_id}-${index}`}
            role="option"
            aria-selected={index === menu.index}
            tabindex="-1"
            class={[
              "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-gray-1000"
            ]}
            onpointermove={() => {
              if (menu) menu.index = index;
            }}
            onmousedown={(event) => {
              event.preventDefault();
              pickItem(item);
            }}
          >
            {#if has_menu_icons}
              <span class="flex h-4 w-4 shrink-0 items-center justify-center text-gray-900">
                {#if item.iconUrl}
                  <img src={item.iconUrl} alt="" class="h-4 w-4 rounded-xs object-cover" />
                {:else if item.icon}
                  <item.icon class="h-3.5 w-3.5" />
                {/if}
              </span>
            {/if}
            <span class="font-medium">{item.label}</span>
            {#if item.caption}
              <span class="min-w-0 flex-1 truncate text-right text-xs text-gray-700"
                >{item.caption}</span
              >
            {/if}
          </button>
        {:else}
          <p class="px-2 py-1.5 text-sm text-gray-700">Nothing matches</p>
        {/each}
      </div>
    {/if}
    <ChipTooltip
      anchorId={chip_tip_anchor_id}
      label={chip_tip.label}
      name={chip_tip.name}
      isShowing={chip_tip.is_showing}
    />
  </div>
</FieldErrorLine>

<style>
  /* Code reads as its own: pink monospace on a light pink box in a chip's shape, a color no app
     tint moves, and a box a line break splits closes on each line. */
  .rich-editor :global(code) {
    margin: 0 1px;
    border-radius: 0.375rem;
    background: hsla(var(--pink-200-hsla) / 1);
    padding: 0.0625rem 0.3125rem;
    color: hsla(var(--pink-900-hsla) / 1);
    font-family: var(--font-mono, ui-monospace, monospace);
    font-size: 0.75rem;
    line-height: 1rem;
    -webkit-box-decoration-break: clone;
    box-decoration-break: clone;
  }

  .rich-editor[data-rich-chips-open] :global([data-rich-chip]) {
    cursor: pointer;
  }

  .rich-editor :global([data-rich-chip][data-markdown^="~~~"]) {
    cursor: pointer;
  }

  /* A dark site icon on the white it was drawn for, in a dark theme: the plate reaches 1px past the
     icon, which keeps its size, and the margin keeps the plate as far from the words beside it as
     a bare icon sits. */
  :global(:root.dark) .rich-editor :global([data-rich-icon-plate]) {
    margin-inline: 1px;
    border-radius: 3px;
    background: white;
    box-shadow: 0 0 0 1px white;
  }

  .rich-editor :global([data-rich-chip]) {
    transition: opacity var(--motion-duration-gentle) var(--motion-ease-out);
  }

  .rich-editor :global([data-rich-chip][data-rich-dimmed]) {
    opacity: 0.5;
  }

  /* A file's chip the next Backspace removes, in the selection's colors. */
  .rich-editor :global([data-rich-chip][data-rich-armed]) {
    background-color: hsla(var(--primary-hsla) / 1);
    color: white;
  }

  /* A selected chip takes the selection's colors, painted behind it over exactly the band the
     selected text beside it gets (measured into the editor's two reach variables) and over its 1px
     margins, square, so the band runs on unbroken. Its label's own highlight goes, or it would
     paint twice. */
  .rich-editor :global([data-rich-chip][data-rich-selected]) {
    position: relative;
    isolation: isolate;
    background-color: transparent;
    color: white;
  }

  .rich-editor :global([data-rich-chip][data-rich-selected]::before) {
    content: "";
    position: absolute;
    z-index: -1;
    inset: calc(-1 * var(--rich-selection-top, 0px)) -1px
      calc(-1 * var(--rich-selection-bottom, 0px)) -1px;
    background-color: hsla(var(--primary-hsla) / 1);
  }

  .rich-editor :global([data-rich-chip][data-rich-selected] *::selection) {
    background-color: transparent;
    color: white;
  }

  /* Menu's glide, on the snappy curve, which lands at once under reduced motion. */
  .is-gliding {
    transition-property: transform, height;
    transition-duration: var(--motion-glide-duration);
    transition-timing-function: var(--motion-spring-snappy);
  }
</style>
