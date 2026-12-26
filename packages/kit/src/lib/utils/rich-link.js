import { on } from "svelte/events";
import {
  escapeRichHtml,
  isRichLinkIconPlated,
  isRichWebHref,
  readRichLinkIconUrls,
  readRichLinkLabel
} from "./rich-text.js";
import { clipToRange, copySelectionParts } from "./selection-copy.js";

// It keeps out of an app's prose styles (not-prose), which would underline it twice and space its
// icon as a picture. An inline-block with its parts inline, never flex items, which the browser
// reads as blocks, so a copy of the sentence would break its line around them. It cuts a long label
// with overflow-x: clip, not hidden, which would set it on its bottom edge instead of the words'
// baseline.
const LINK_CLASSES =
  "not-prose text-gray-1000 border-gray-alpha-600 hover:border-gray-1000 inline-block max-w-full overflow-x-clip text-ellipsis whitespace-nowrap border-b align-baseline leading-[1.15]";

// Each icon sits at the top of the link's one line, half the room it leaves above and below it, so
// it is in the line's middle whatever the font.
const ARROW_HTML =
  '<svg data-rich-link-arrow class="my-[calc((1lh-0.75rem)/2)] inline-block h-3 w-3 align-top" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M5 11 11 5M6 5h5v5" /></svg>';

// A dark site icon carries data-rich-link-icon-plate, which app.css puts on a white plate in a dark
// theme, so the plate reaches HTML drawn anywhere on a Kit page. Shown only once it loads (hidden
// until then), which its display must not undo.
const ICON_CLASSES =
  "my-[calc((1lh-0.875rem)/2)] h-3.5 w-3.5 rounded-xs object-cover align-top [&:not([hidden])]:inline-block";

/**
 * A web link as markup, the one way a chat message draws it, for HTML an app draws itself (a
 * reply's Markdown, an issue's description): its site's own icon, asked of the site at each path it
 * may keep one (readRichLinkIconUrls), never of a third party; the arrow until the icon loads, and
 * for good when it fails; a dark icon on a white plate in a dark theme, as faviconPlate says; its
 * label; opening in a new tab. Its icon shows only inside an element listenToRichLinks hears. Null
 * for an address not on the web (a file, a mail address), which the app draws its own way.
 *
 * @param {string} href
 * @param {string} label What it reads as; a bare address (no label, or the address itself) reads as
 *   its host and path.
 * @param {{
 *   showFavicons?: boolean;
 *   faviconPlate?: "dark" | "all" | "none";
 *   darkFaviconHosts?: string[];
 * }} [options]
 * @returns {string | null}
 */
export function renderRichLinkHtml(
  href,
  label,
  { showFavicons = true, faviconPlate = "dark", darkFaviconHosts = [] } = {}
) {
  if (!isRichWebHref(href) || href.toLowerCase().startsWith("mailto:")) return null;

  const is_bare = !label || label === href;
  const shown_label = is_bare ? readRichLinkLabel(href) : label;
  const [icon_url, ...next_icon_urls] = showFavicons ? readRichLinkIconUrls(href) : [];
  let icon_html = "";

  if (icon_url) {
    const is_plated = isRichLinkIconPlated(href, { faviconPlate, darkFaviconHosts });
    const next = next_icon_urls.length
      ? ` data-rich-link-icon-next="${escapeRichHtml(next_icon_urls.join(" "))}"`
      : "";

    const plate = is_plated ? " data-rich-link-icon-plate" : "";

    icon_html = `<img src="${escapeRichHtml(icon_url)}" alt="" hidden data-rich-link-icon${next}${plate} class="${ICON_CLASSES}" />`;
  }

  const address = escapeRichHtml(href);
  // A bare address shows shortened, so a copy over it gives it whole (listenToRichLinks).
  const bare = is_bare ? " data-rich-link-bare" : "";

  return `<a href="${address}" title="${address}" target="_blank" rel="noopener noreferrer" data-rich-link${bare} class="${LINK_CLASSES}">${ARROW_HTML}${icon_html}<span class="ms-1">${escapeRichHtml(shown_label)}</span></a>`;
}

/** @param {HTMLImageElement} image A link's icon, waiting hidden behind its arrow. */
function showLoadedIcon(image) {
  const arrow = image.previousElementSibling;

  if (arrow?.hasAttribute("data-rich-link-arrow")) arrow.remove();

  image.hidden = false;
}

/** @param {HTMLImageElement} image An icon that did not load: the next path, or the arrow. */
function moveToNextIcon(image) {
  const [next_icon_url, ...rest] = image.dataset.richLinkIconNext?.split(" ").filter(Boolean) ?? [];

  if (!next_icon_url) {
    image.remove();
    return;
  }

  if (rest.length) image.dataset.richLinkIconNext = rest.join(" ");
  else delete image.dataset.richLinkIconNext;

  image.src = next_icon_url;
}

/** @param {Event} event */
function readLinkIcon(event) {
  const image = event.target;

  return image instanceof HTMLImageElement && image.hasAttribute("data-rich-link-icon")
    ? image
    : null;
}

/**
 * What a copy gives for each link renderRichLinkHtml drew inside `root` that the selection's range
 * takes words of: a bare address, which shows as its host and path, its full address once the
 * selection takes in all its words; otherwise, and for a labelled link, the words selected, as of
 * any other text.
 *
 * @param {HTMLElement} root
 * @param {Range} range
 * @returns {import("./selection-copy.js").CopiedPart[]}
 */
function readCopiedLinks(root, range) {
  /** @type {import("./selection-copy.js").CopiedPart[]} */
  const parts = [];

  for (const link of Array.from(root.querySelectorAll("a[data-rich-link]"))) {
    if (!(link instanceof HTMLElement) || !range.intersectsNode(link)) continue;

    const whole = link.ownerDocument.createRange();

    whole.selectNodeContents(link);

    const selected = clipToRange(whole, range);
    const words = selected.toString();

    if (!words.trim()) continue;

    // By its words, not its ends: a drag over all of them ends inside the label's text, short of
    // the link's own end.
    const is_address = link.hasAttribute("data-rich-link-bare") && words === whole.toString();

    parts.push(
      is_address
        ? { within: whole, text: link.getAttribute("href") ?? "" }
        : { within: selected, text: words }
    );
  }

  return parts;
}

/**
 * Shows the icons of the links renderRichLinkHtml drew inside the node, each once it loads, moving
 * on to the site's next path when one fails and keeping the arrow when none loads, and gives a copy
 * over a bare address the full address it shortens. An attachment (`{@attach listenToRichLinks}`)
 * on whatever holds the app's HTML. Load and error events do not bubble, so it hears them as they
 * pass down, and it settles the icons that finished first.
 *
 * @param {HTMLElement} node
 * @returns {() => void}
 */
export function listenToRichLinks(node) {
  const stop_copy = copySelectionParts(node, (range) => readCopiedLinks(node, range));
  const stop_load = on(
    node,
    "load",
    (event) => {
      const image = readLinkIcon(event);

      if (image?.hidden) showLoadedIcon(image);
    },
    { capture: true }
  );

  const stop_error = on(
    node,
    "error",
    (event) => {
      const image = readLinkIcon(event);

      if (image) moveToNextIcon(image);
    },
    { capture: true }
  );

  const waiting_icons = Array.from(node.querySelectorAll("img[data-rich-link-icon][hidden]"));

  for (const image of waiting_icons) {
    if (!(image instanceof HTMLImageElement) || !image.complete) continue;

    if (image.naturalWidth > 0) showLoadedIcon(image);
    else moveToNextIcon(image);
  }

  return () => {
    stop_load();
    stop_error();
    stop_copy();
  };
}
