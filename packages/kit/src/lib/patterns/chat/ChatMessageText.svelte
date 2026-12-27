<script lang="ts">
  import type { Component, Snippet } from "svelte";
  import { on } from "svelte/events";
  import { prefersReducedMotion } from "svelte/motion";
  import ChatCodeBlock from "../../ui/code/ChatCodeBlock.svelte";
  import { shortenFileName } from "../../ui/input/files.js";
  import { renderIconHtml } from "../../ui/input/icon-html.js";
  import { merge } from "../../utils/css.js";
  import { motionHeightChange } from "../../utils/motion.js";
  import { listenToRichLinks, renderRichLinkHtml } from "../../utils/rich-link.js";
  import { escapeRichHtml, linkRichNodes, parseRichMarkdown } from "../../utils/rich-text.js";
  import type { RichNode } from "../../utils/rich-text.js";
  import { listenToRichCodeBlocks, renderRichCodeBlockHtml } from "./code-block.js";
  import { copyFileChipNames, copyMessageAsSent } from "./message-copy.js";
  import { splitMessageText } from "./message-text.js";

  /** A file in the text, as the app describes it: what a rich textarea's describeFile answers. */
  type MessageFile = { icon?: Component<{ class?: string }>; iconUrl?: string };

  /** What the prose snippet is called with beside a part's words. */
  type MessageProse = {
    /** The part's place among the message's parts. */
    index: number;
    /** The part as typed, so two parts with the same words stay apart. */
    source: string;
    /**
     * A file's chip as markup, for HTML the app draws itself, such as from its own markdown in
     * place of a link: drawn as Kit's prose draws it, from describeFile, and opening through
     * onopenchip. Null where describeFile answers no file, so the app draws the link its own way.
     */
    renderFileChip: (href: string, label: string) => string | null;
    /**
     * A web link as markup, as Kit's prose draws it: the site's icon, the arrow until it loads or
     * when it fails, the dark plate as faviconPlate says, its label, opening in a new tab; its icon
     * heard by the message. Null for an address not on the web.
     */
    renderLink: (href: string, label: string) => string | null;
    /**
     * A code block as markup, as Kit's prose draws it: its language, or "Code", over its lines,
     * highlighted by highlightCode, with Copy, which the message gives it and which copies exactly
     * its lines.
     */
    renderCodeBlock: (language: string, text: string) => string;
  };

  type Props = {
    text?: string;
    /**
     * Renders one prose part, such as markdown as HTML; plain text with its line breaks if absent.
     * Called with the part's words (a list item's wrapped lines joined), its index among the
     * message's parts, its source as typed, and renderFileChip, renderLink and renderCodeBlock,
     * Kit's file chip, web link and code block as markup.
     */
    prose?: Snippet<[string, MessageProse]>;
    /**
     * Whether the message's pastes are marked, fenced by a composer that knows what was pasted: the
     * rest then reads as prose however many lines it runs. Without it, a paragraph of six or more
     * lines that is not mostly a list is guessed to be pasted, as for older messages.
     */
    hasMarkedPastes?: boolean;
    /**
     * Content already rendered, such as a Markdown reply with its lists, tables and code: clipped
     * and opened as prose is, and never split into pasted blocks. Takes the place of `text`.
     */
    children?: Snippet;
    /** Whether the message's prose shows in full; bind it to keep it open across a thread's visits. */
    open?: boolean;
    /** How many lines of prose show before Show more, counted in the bubble's line height. */
    lines?: number;
    /**
     * Whether the text is still arriving, as a streaming reply's: it streams in open with no
     * toggle, and stays open when it finishes, with Show less at its end once it ran past its
     * lines. Drawn again later without it, the text starts clipped.
     */
    isRunning?: boolean;
    /**
     * Whether a web address in plain prose shows its site's favicon, asked of the site itself, with
     * the arrow where it has none. Off, every link shows the arrow and no site is asked.
     */
    showFavicons?: boolean;
    /**
     * Which site icons sit on a white plate in a dark theme, where a dark icon on a clear
     * background would not show: the dark ones (the common sites Kit knows, GitHub among them, and
     * darkFaviconHosts), every site's, or none. As the composer's.
     */
    faviconPlate?: "dark" | "all" | "none";
    /**
     * The app's own sites whose icon is a dark mark on a clear background, by host name (with or
     * without www.), plated as the sites Kit knows are.
     */
    darkFaviconHosts?: string[];
    /**
     * The file an app address in the text is, such as an image pasted into the message: drawn as
     * the composer drew it, a chip with its thumbnail or icon and its name, in Kit's prose and in
     * the app's own through renderFileChip. Without it, the file shows as its name.
     */
    describeFile?: (href: string) => MessageFile | null | undefined;
    /**
     * Opens a file's chip the app's own way, such as in a modal: a click or Enter on it calls it,
     * in Kit's prose and in the app's own markup from renderFileChip alike.
     */
    onopenchip?: (chip: { href: string; label: string }) => void;
    /** The most characters a file's chip shows of its name, as in the composer. */
    fileNameLength?: number;
    /**
     * The app's highlighting for a code block: one line of markup per line of text (the same
     * characters, escaped, in the app's token spans, such as shiki's css-variables theme, whose
     * colors the block sets), or null to draw it plain. A highlighter loaded on demand can answer
     * null first and read a rune, and the block draws again in place when it answers. Every code
     * block takes it, in Kit's prose and through renderCodeBlock; a paste never does.
     */
    highlightCode?: (language: string, text: string) => string[] | null;
    class?: string;
  };

  let {
    text = "",
    prose = undefined,
    hasMarkedPastes = false,
    children = undefined,
    open = $bindable(false),
    lines = 20,
    isRunning = false,
    showFavicons = true,
    faviconPlate = "dark",
    darkFaviconHosts = [],
    describeFile = undefined,
    onopenchip = undefined,
    fileNameLength = 28,
    highlightCode = undefined,
    class: classes = ""
  }: Props = $props();

  // A reply streams in open, so nothing clips the words the reader is watching arrive.
  $effect.pre(() => {
    if (isRunning) open = true;
  });

  const FADE = "linear-gradient(to bottom, black 70%, transparent)";

  type Part = ReturnType<typeof splitMessageText>[number] | { kind: "rendered" };

  let parts: Part[] = $derived(
    children
      ? [{ kind: "rendered" }]
      : splitMessageText(text, { has_marked_pastes: hasMarkedPastes })
  );
  let root: HTMLDivElement | undefined = $state();
  let prose_elements: (HTMLDivElement | undefined)[] = $state([]);
  let clamp_heights: number[] = $state([]);
  let long_prose: boolean[] = $state([]);

  // Whether a prose part runs past the clamp, measured again whenever its width changes.
  function measureProse(index: number) {
    return (node: HTMLElement) => {
      function measure() {
        const line = Number.parseFloat(getComputedStyle(node).lineHeight) || 24;

        clamp_heights[index] = line * lines;
        long_prose[index] = node.scrollHeight > line * lines + line / 2;
      }

      measure();

      const observer = new ResizeObserver(measure);

      observer.observe(node);
      return () => observer.disconnect();
    };
  }

  const FOCUSABLE_SELECTOR =
    'a[href], button, input, select, textarea, summary, iframe, [contenteditable], [tabindex]:not([tabindex="-1"])';

  // While a prose part is clamped, what ends past its fold (a link, a file chip, a code block's
  // Copy) is inert, so Tab never lands on what the reader has not revealed nor scrolls the clipped
  // text to show it. What shows above the fold stays reachable, and Show more puts the rest back.
  function keepFoldOutOfTabOrder(is_clamped: boolean, clamp_height: number) {
    return (node: HTMLElement) => {
      if (!is_clamped) return;

      const folded = new Set<HTMLElement>();

      function fold() {
        const fold_line = node.getBoundingClientRect().top + clamp_height;

        for (const element of Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))) {
          const is_past_fold = element.getBoundingClientRect().bottom > fold_line + 0.5;

          if (is_past_fold && !element.inert) {
            element.inert = true;
            folded.add(element);
          } else if (!is_past_fold && folded.has(element)) {
            element.inert = false;
            folded.delete(element);
          }
        }
      }

      fold();

      // Content drawn later (a code block's Copy, an app's chips) and a width that wraps the lines
      // differently both move what sits past the fold.
      const mutation_observer = new MutationObserver(fold);
      const resize_observer = new ResizeObserver(fold);

      mutation_observer.observe(node, { childList: true, subtree: true });
      resize_observer.observe(node);

      return () => {
        mutation_observer.disconnect();
        resize_observer.disconnect();

        for (const element of folded) element.inert = false;
      };
    };
  }

  function findScrollport(element: HTMLElement) {
    for (let node = element.parentElement; node; node = node.parentElement) {
      const overflow = getComputedStyle(node).overflowY;

      if ((overflow === "auto" || overflow === "scroll") && node.scrollHeight > node.clientHeight)
        return node;
    }

    return null;
  }

  // Show less leaves the reader below a message that shrank above them; its top comes back into
  // view so they land on the message, not past it.
  function bringTopIntoView() {
    if (!root) return;

    const scrollport = findScrollport(root);
    const visible_top = scrollport ? scrollport.getBoundingClientRect().top : 0;

    if (root.getBoundingClientRect().top >= visible_top) return;

    root.scrollIntoView({
      block: "start",
      behavior: prefersReducedMotion.current ? "auto" : "smooth"
    });
  }

  // Plain prose as the composer wrote it: its markdown formatting (**bold**, _italic_, ~~struck~~,
  // `code`) shown as the composer shows it, and its web addresses as links.
  function readProseNodes(prose_text: string) {
    return linkRichNodes(parseRichMarkdown(prose_text), "address");
  }

  // A code block as markup, the one way a message draws one, in its own prose and in HTML an app's
  // prose snippet draws. Called while either draws, so a highlighter that reads a rune draws it
  // again.
  function renderCodeBlock(language: string, text: string) {
    return renderRichCodeBlockHtml(language, text, { lines: highlightCode?.(language, text) });
  }

  // A web link as markup, the one way a message draws it, in its own prose and in HTML an app's
  // prose snippet draws; listenToRichLinks on the message shows its icon.
  function renderLink(href: string, label: string) {
    return renderRichLinkHtml(href, label, { showFavicons, faviconPlate, darkFaviconHosts });
  }

  // Laid out as a message link is (rich-link.js): an inline-block with its parts inline, so a copy
  // of the sentence keeps its name on the line, a long one cut sideways only, and its icon in the
  // middle of its line.
  const FILE_CHIP_CLASSES =
    "bg-gray-alpha-200 text-gray-1000 not-prose mx-px inline-block max-w-full overflow-x-clip text-ellipsis whitespace-nowrap rounded-md px-[0.3125rem] py-px align-baseline text-xs leading-4";
  const OPENING_FILE_CHIP_CLASSES =
    "hover:bg-gray-alpha-300 focus-visible:ring-primary focus-visible:outline-hidden focus-visible:ring-focus";
  const FILE_ICON_PLACE_CLASSES = "my-[calc((1lh-0.75rem)/2)] align-top";

  // A file's chip as markup, the one way a message draws it, in its own prose and in HTML an app's
  // prose snippet draws: its thumbnail or icon and its name, shortened, whole on hover; a button
  // when the app opens chips, which listenToFileChips opens. It keeps out of an app's prose styles
  // (not-prose), which would space its thumbnail as a picture.
  function renderFileChip(href: string, label: string) {
    const file = describeFile?.(href);

    if (!file) return null;

    let icon_html = "";

    if (file.iconUrl) {
      icon_html = `<img src="${escapeRichHtml(file.iconUrl)}" alt="" class="${FILE_ICON_PLACE_CLASSES} inline-block h-3 w-3 rounded-xs object-cover" />`;
    } else if (file.icon) {
      icon_html = renderIconHtml(file.icon, {
        size_class: "h-3 w-3",
        place_class: FILE_ICON_PLACE_CLASSES
      });
    }

    const name_html = `<span class="${icon_html ? "ms-1 " : ""}font-medium">${escapeRichHtml(shortenFileName(label, fileNameLength))}</span>`;
    const attributes = `title="${escapeRichHtml(label)}" data-chat-file-chip data-href="${escapeRichHtml(href)}" data-label="${escapeRichHtml(label)}"`;

    if (!onopenchip) {
      return `<span ${attributes} class="${FILE_CHIP_CLASSES}">${icon_html}${name_html}</span>`;
    }

    return `<button type="button" ${attributes} class="${FILE_CHIP_CLASSES} ${OPENING_FILE_CHIP_CLASSES}">${icon_html}${name_html}</button>`;
  }

  // A file's chip opens the app's way, whoever drew its markup: a button, so a click and Enter
  // both arrive as a click.
  function listenToFileChips(node: HTMLElement) {
    return on(node, "click", (event) => {
      const chip =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>("[data-chat-file-chip]")
          : null;

      if (!chip || !node.contains(chip)) return;

      onopenchip?.({ href: chip.dataset.href ?? "", label: chip.dataset.label ?? "" });
    });
  }

  // A copy that reaches the fold (Show more, a block's line count, a closed block's lines past its
  // first) gives the message as it was sent, never the fold's own words, with whatever else the
  // selection takes in around it; one inside a part's words or a block's lines is the browser's.
  // Content already rendered keeps the browser's copy. A file's chip copies as its whole name.
  function listenToCopy(node: HTMLElement) {
    const stop_sent = copyMessageAsSent(node, () =>
      children ? null : { text, parts, proseElements: prose_elements }
    );

    const stop_chips = copyFileChipNames(node);

    return () => {
      stop_sent();
      stop_chips();
    };
  }

  async function toggleProse(element: HTMLElement | undefined) {
    const is_closing = open;

    await motionHeightChange(element, () => (open = !open));

    if (is_closing) bringTopIntoView();
  }
</script>

<!-- Each kept on one line: the prose keeps its whitespace, so any space between pieces would show. -->
<!-- prettier-ignore -->
{#snippet proseNodes(nodes: RichNode[])}{#each nodes as node, index (index)}{#if node.type === "text"}{node.text}{:else if node.type === "break"}<br />{:else if node.type === "code"}<code class="message-code">{node.text}</code>{:else if node.type === "link"}{@render proseLink(node)}{:else if node.type === "paste"}<span class="whitespace-pre-wrap">{node.text}</span>{:else if node.type === "codeblock"}{@render codeBlock(node)}{:else if node.type === "strong"}<strong>{@render proseNodes(node.children)}</strong>{:else if node.type === "em"}<em>{@render proseNodes(node.children)}</em>{:else}<s>{@render proseNodes(node.children)}</s>{/if}{/each}{/snippet}

<!-- prettier-ignore -->
{#snippet proseLink(node: Extract<RichNode, { type: "link" }>)}{@html renderLink(node.href, node.isBare ? node.href : node.label) ?? renderFileChip(node.href, node.label) ?? escapeRichHtml(node.label)}{/snippet}

<!-- A fence inside prose, as one under a list item: a code block in its place, indented as its
     item's text is. On one line, as prose keeps every space it is given. -->
<!-- prettier-ignore -->
{#snippet codeBlock(node: Extract<RichNode, { type: "codeblock" }>)}<span class="block" style:margin-left={node.indent ? `${node.indent.length}ch` : undefined}>{@html renderCodeBlock(node.language, node.text)}</span>{/snippet}

<div
  bind:this={root}
  {@attach listenToFileChips}
  {@attach listenToRichLinks}
  {@attach listenToRichCodeBlocks}
  {@attach listenToCopy}
  class={merge("space-y-2 min-w-0", classes)}
  data-chat-message-text
>
  {#each parts as part, index (index)}
    {#if part.kind === "prose" || part.kind === "rendered"}
      {@const is_clamped = long_prose[index] && !open}
      <!-- It clips, and while clamped fades, to its own box: 4px inside each side, which the text
           keeps out of, are room for a focus ring on a chip or link at a line's edge. -->
      <div
        bind:this={prose_elements[index]}
        {@attach measureProse(index)}
        {@attach keepFoldOutOfTabOrder(is_clamped, clamp_heights[index])}
        class="-mx-1 overflow-hidden px-1"
        style:max-height={is_clamped ? `${clamp_heights[index]}px` : undefined}
        style:mask-image={is_clamped ? FADE : undefined}
      >
        {#if part.kind === "rendered"}
          {@render children?.()}
        {:else if prose}
          {@render prose(part.text, {
            index,
            source: part.source,
            renderFileChip,
            renderLink,
            renderCodeBlock
          })}
        {:else}
          <!-- The bubble's line height, which the clip counts in, rather than a paragraph's own. Kept
               on one line, as any space between its pieces would show. -->
          <!-- prettier-ignore -->
          <p class="whitespace-pre-wrap break-words leading-[inherit]">{@render proseNodes(readProseNodes(part.text))}</p>
        {/if}
      </div>
      {#if long_prose[index] && !isRunning}
        <button
          type="button"
          class="tg-touch-target text-xs font-medium text-gray-900 hover:text-gray-1000"
          aria-expanded={open}
          onclick={() => toggleProse(prose_elements[index])}
        >
          {open ? "Show less" : "Show more"}
        </button>
      {/if}
    {:else if part.is_code}
      {@const code = part.lines.join("\n")}
      <ChatCodeBlock
        language={part.language}
        text={code}
        lines={highlightCode?.(part.language, code)}
      />
    {:else}
      <!-- Pasted text (a log, a stack trace), previewed and opened in place. -->
      <ChatCodeBlock text={part.lines.join("\n")} isPasted />
    {/if}
  {/each}
</div>

<style>
  /* Code as the composer draws it: pink monospace on a light pink box in a chip's shape, a color no
     app tint moves, closing on each line a break splits it across. */
  .message-code {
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
</style>
