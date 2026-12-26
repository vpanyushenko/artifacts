import { mount, unmount } from "svelte";
import { createSubscriber } from "svelte/reactivity";
import CopyButton from "../../ui/button/CopyButton.svelte";
import { CODE_LINES_WRAP_CLASSES, readHighlightedLines } from "../../ui/code/code-lines.js";
import { escapeRichHtml } from "../../utils/rich-text.js";

// It keeps out of an app's prose styles (not-prose), which would restyle its lines as a pre.
const BLOCK_CLASSES =
  "not-prose bg-background-100 border-gray-alpha-300 my-1 block overflow-hidden whitespace-normal rounded-lg border";

const HEADER_CLASSES =
  "flex items-center justify-between gap-2 py-1 pl-3 pr-1 text-xs text-gray-900";

const LINES_CLASSES = `text-gray-1000 border-gray-alpha-200 block border-t px-3 py-2 font-mono text-xs leading-5 ${CODE_LINES_WRAP_CLASSES}`;

/**
 * A code block as markup, the one way a chat message draws one, for HTML an app draws itself (a
 * reply's Markdown, an issue's description, a fence inside a list item): its language, or "Code",
 * over its lines, with Copy at the header's end. Copy shows only inside an element
 * listenToRichCodeBlocks hears, and copies the lines as written. Its pieces are spans, so it sits
 * in a paragraph or a list item as well as between them.
 *
 * @param {string} language
 * @param {string} text Its lines, as written inside the fence.
 * @param {{ lines?: string[] | null }} [options] Its lines as markup, one per line of text (the
 *   same characters, escaped, in the app's token spans), drawn in place of the escaped text.
 * @returns {string}
 */
export function renderRichCodeBlockHtml(language, text, { lines = undefined } = {}) {
  const header = `<span class="${HEADER_CLASSES}"><span class="font-mono">${escapeRichHtml(language || "Code")}</span><span data-rich-code-copy></span></span>`;
  const markup = readHighlightedLines(text, lines)?.join("\n") ?? escapeRichHtml(text);

  return `<span data-chat-code-block class="${BLOCK_CLASSES}">${header}<span data-rich-code-lines class="${LINES_CLASSES}">${markup}</span></span>`;
}

/**
 * Gives each code block renderRichCodeBlockHtml drew inside the node its Copy, Kit's CopyButton,
 * which copies exactly the block's lines as they are at the click: an attachment (`{@attach
 * listenToRichCodeBlocks}`) on whatever holds the app's HTML. Blocks drawn later, as a reply
 * streams in, get theirs as they arrive, and a block's Copy goes with it. A block whose lines an
 * app writes into in place keeps its one Copy, so a press held while a line arrives still lands.
 * Copy waits, disabled, while its block has no line yet (a fence still streaming its first).
 *
 * @param {HTMLElement} node
 * @returns {() => void}
 */
export function listenToRichCodeBlocks(node) {
  /** @type {Map<Element, ReturnType<typeof mount>>} */
  const copies = new Map();

  function syncCopies() {
    for (const slot of Array.from(node.querySelectorAll("[data-rich-code-copy]"))) {
      if (copies.has(slot)) continue;

      const block = slot.closest("[data-chat-code-block]");
      const readLines = () => block?.querySelector("[data-rich-code-lines]")?.textContent ?? "";
      // Asked again as the block's lines change, which nothing reactive tells Copy.
      const trackLines = createSubscriber((update) => {
        if (!block) return;

        const observer = new MutationObserver(update);

        observer.observe(block, { childList: true, characterData: true, subtree: true });

        return () => observer.disconnect();
      });

      copies.set(
        slot,
        mount(CopyButton, {
          target: slot,
          props: {
            // Read when Copy is pressed, not when it was mounted.
            get text() {
              return readLines();
            },
            get isDisabled() {
              trackLines();

              return readLines() === "";
            },
            size: "small"
          }
        })
      );
    }

    for (const [slot, copy] of copies) {
      if (node.contains(slot)) continue;

      unmount(copy);
      copies.delete(slot);
    }
  }

  syncCopies();

  const observer = new MutationObserver(syncCopies);

  observer.observe(node, { childList: true, subtree: true });

  return () => {
    observer.disconnect();

    for (const copy of copies.values()) unmount(copy);

    copies.clear();
  };
}
