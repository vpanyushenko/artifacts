/**
 * The rich textarea's text, as nodes: what its markdown reads as, what the editor draws and reads
 * back, and what a person sees. Pure, so it holds no DOM; the editor walks its own element with
 * `readRichNodes`.
 *
 * A link's `shownLabel` is the label its chip showed when it was read from the editor (the app's
 * name for it now), which is what a person sees; `label` is the one saved in the markdown. Its
 * `plainText` is what its chip stands for in the plain text, from the item's `text`.
 *
 * A `paste` is text the composer marked as pasted (a log, a stack trace), drawn as one chip and
 * saved as a fence of tildes with no language on lines of its own, so the message it is sent in
 * shows it as pasted. Any other fence, of backticks, with a language or indented under a list item,
 * is a `codeblock`: code typed or written in a block, its language from the fence and its indent
 * kept.
 *
 * @typedef {{ type: "text"; text: string }
 *   | { type: "strong" | "em" | "s"; children: RichNode[] }
 *   | { type: "code"; text: string }
 *   | {
 *       type: "link";
 *       href: string;
 *       label: string;
 *       isBare?: boolean;
 *       shownLabel?: string;
 *       plainText?: string;
 *     }
 *   | { type: "break" }
 *   | { type: "paste"; text: string }
 *   | { type: "codeblock"; language: string; indent: string; text: string }} RichNode
 */

// An address ends before trailing punctuation, as GitHub's autolinks do (. , ; : ! ? and the marks
// * _ ~), so one in bold or italics ends where its mark closes. Inside it, they stay in it.
const URL_PATTERN = /^https?:\/\/[^\s<>()]+[^\s<>().,;:!?*_~]/;
const AUTOLINK_PATTERN = /^<(https?:\/\/[^\s<>]+)>/;
const LINK_PATTERN = /^\[((?:\\.|[^\]\\])+)\]\((?:<((?:\\.|[^>\\\n])+)>|((?:\\.|[^()\s\\])+))\)/;
const TYPED_WORD_PATTERN = /(?:^|\s)(\S+)\s$/;
const WWW_PATTERN = /^www\.[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:[/?#][^\s<>()]*[^\s<>().,;:!?*_~])?/i;
// The endings a bare domain is read by when an app opts in: common web ones only. Endings that are
// also file extensions (.md, .py, .sh, .rs, .pl, .cc, .ml, .ps) are left out, so README.md stays
// text.
const DOMAIN_ENDINGS = [
  "com",
  "org",
  "net",
  "io",
  "dev",
  "app",
  "co",
  "ai",
  "gg",
  "xyz",
  "info",
  "biz",
  "edu",
  "gov",
  "me",
  "tv",
  "fm",
  "us",
  "uk",
  "ca",
  "de",
  "fr",
  "nl",
  "es",
  "it",
  "jp",
  "au",
  "in",
  "br",
  "eu",
  "ch",
  "se",
  "no",
  "fi",
  "dk",
  "be",
  "at",
  "nz",
  "ie",
  "kr",
  "tech",
  "cloud",
  "site",
  "online",
  "store",
  "blog",
  "page",
  "design",
  "studio",
  "so",
  "to"
];

const DOMAIN_PATTERN = new RegExp(
  `^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+(?:${DOMAIN_ENDINGS.join("|")})(?![a-z0-9-])(?:[/?#][^\\s<>()]*[^\\s<>().,;:!?*_~])?`,
  "i"
);

const ESCAPABLE = new Set(["\\", "*", "_", "`", "~", "[", "]"]);
const MARKS = { strong: "**", em: "_", s: "~~" };
// A fence stands on lines of its own, three or more backticks or tildes with what follows them
// (its language), and closes on a line of at least as many of the same.
const FENCE_OPEN = /^( *)(`{3,}|~{3,})([^`]*)$/;
const FENCE_CLOSE = /^ *(`{3,}|~{3,})\s*$/;
const BLOCK_TAGS = new Set(["DIV", "P"]);

/** @type {[string, "strong" | "em" | "s", boolean][]} */
const DELIMITERS = [
  ["**", "strong", false],
  ["~~", "s", false],
  ["~", "s", true],
  ["_", "em", true],
  ["*", "em", false]
];

/** @param {string | undefined} char */
function isWordChar(char) {
  return Boolean(char) && /[\p{L}\p{N}]/u.test(/** @type {string} */ (char));
}

/**
 * @param {RichNode[]} nodes
 * @param {string} value
 */
function pushText(nodes, value) {
  if (!value) return;

  const last = nodes[nodes.length - 1];

  if (last?.type === "text") last.text += value;
  else nodes.push({ type: "text", text: value });
}

/** @param {string} value */
function unescapeLabel(value) {
  return value.replace(/\\([\\*_`~[\]<])/g, "$1");
}

/** @param {string} value */
function unescapeHref(value) {
  return value.replace(/\\([\\()<>])/g, "$1");
}

/**
 * The code span, link or URL that starts at `index`, as its node and length; null when none does.
 *
 * @param {string} source
 * @param {number} index
 * @returns {{ node: RichNode; length: number } | null}
 */
function readAtom(source, index) {
  const char = source[index];

  if (char === "`") {
    let run = 1;

    while (source[index + run] === "`") run += 1;

    const fence = "`".repeat(run);
    let search = index + run;

    // A code span closes on a run of exactly as many backticks as opened it.
    while (search < source.length) {
      const end = source.indexOf(fence, search);

      if (end < 0) return null;

      let after = end + run;

      if (source[after] !== "`") {
        let text = source.slice(index + run, end);

        if (text.length > 1 && text.startsWith(" ") && text.endsWith(" ") && text.trim()) {
          text = text.slice(1, -1);
        }

        return text ? { node: { type: "code", text }, length: after - index } : null;
      }

      while (source[after] === "`") after += 1;

      search = after;
    }

    return null;
  }

  if (char === "[") {
    const match = source.slice(index).match(LINK_PATTERN);

    if (match) {
      return {
        node: {
          type: "link",
          href: unescapeHref(match[2] ?? match[3]),
          label: unescapeLabel(match[1])
        },
        length: match[0].length
      };
    }
  }

  if (char === "<") {
    const match = source.slice(index).match(AUTOLINK_PATTERN);

    if (match) {
      return {
        node: { type: "link", href: match[1], label: match[1], isBare: true },
        length: match[0].length
      };
    }
  }

  if (char === "h" && !isWordChar(source[index - 1])) {
    const match = source.slice(index).match(URL_PATTERN);

    if (match) {
      return {
        node: { type: "link", href: match[0], label: match[0], isBare: true },
        length: match[0].length
      };
    }
  }

  return null;
}

/**
 * Whether `source` leaves a single `mark_char` open: one that could open a span (something other
 * than a space follows it) and that no later one closes, by `readDelimited`'s own rules. Escapes,
 * code spans, links and URLs are passed over, and a lone mark that can neither open nor close (as
 * in `2 * 3`) counts for nothing.
 *
 * @param {string} source
 * @param {string} mark_char
 */
function hasOpenSingleMark(source, mark_char) {
  const is_word_bounded = DELIMITERS.some(([mark, , bounded]) => mark === mark_char && bounded);
  let is_open = false;
  let index = 0;

  while (index < source.length) {
    if (source[index] === "\\") {
      index += 2;
      continue;
    }

    const atom = readAtom(source, index);

    if (atom) {
      index += atom.length;
      continue;
    }

    let run = 0;

    while (source[index + run] === mark_char) run += 1;

    if (run === 1) {
      const before = source[index - 1];
      const after = source[index + 1];
      const can_close = is_open && !/\s/.test(before) && (!is_word_bounded || !isWordChar(after));
      const can_open =
        Boolean(after) && !/\s/.test(after) && (!is_word_bounded || !isWordChar(before));

      if (can_close) is_open = false;
      else if (can_open) is_open = true;
    }

    index += Math.max(run, 1);
  }

  return is_open;
}

/**
 * The span a delimiter wraps from `start`, or null. Code spans, links and URLs inside it are passed
 * over whole, so a mark character in them never closes it.
 *
 * @param {string} source
 * @param {number} start
 * @param {string} mark
 * @param {boolean} is_word_bounded
 */
function readDelimited(source, start, mark, is_word_bounded) {
  if (is_word_bounded && isWordChar(source[start - 1])) return null;

  const content_start = start + mark.length;

  if (!source[content_start] || /\s/.test(source[content_start])) return null;

  let index = content_start;

  while (index < source.length) {
    if (source[index] === "\\") {
      index += 2;
      continue;
    }

    const atom = readAtom(source, index);

    if (atom) {
      index += atom.length;
      continue;
    }

    // A single mark never closes inside a run of itself (`_` inside `__`, `*` inside `**`).
    if (mark.length === 1 && source[index] === mark && source[index + 1] === mark) {
      while (source[index] === mark) index += 1;
      continue;
    }

    if (source.startsWith(mark, index) && index > content_start) {
      let close = index;

      // A longer run (`***`) closes on its last characters only when the span holds a single mark
      // still open (`**a*b***`); otherwise its first close it (`**a***b*`), as CommonMark reads them.
      if (mark.length > 1 && hasOpenSingleMark(source.slice(content_start, index), mark[0])) {
        while (source[close + mark.length] === mark[0]) close += 1;
      }

      const after = source[close + mark.length];
      const is_closing = !/\s/.test(source[close - 1]) && (!is_word_bounded || !isWordChar(after));

      if (is_closing)
        return { inner: source.slice(content_start, close), end: close + mark.length };
    }

    index += 1;
  }

  return null;
}

/**
 * @param {string} source
 * @returns {RichNode[]}
 */
function parseInline(source) {
  /** @type {RichNode[]} */
  const nodes = [];
  let index = 0;

  while (index < source.length) {
    const char = source[index];

    if (char === "\\" && (ESCAPABLE.has(source[index + 1]) || source[index + 1] === "<")) {
      pushText(nodes, source[index + 1]);
      index += 2;
      continue;
    }

    const atom = readAtom(source, index);

    if (atom) {
      nodes.push(atom.node);
      index += atom.length;
      continue;
    }

    // Backticks that open no code span are text, the whole run of them.
    if (char === "`") {
      let run = 1;

      while (source[index + run] === "`") run += 1;

      pushText(nodes, "`".repeat(run));
      index += run;
      continue;
    }

    let is_matched = false;

    for (const [mark, type, is_word_bounded] of DELIMITERS) {
      if (!source.startsWith(mark, index)) continue;

      const span = readDelimited(source, index, mark, is_word_bounded);

      if (!span) continue;

      nodes.push({ type, children: parseInline(span.inner) });
      index = span.end;
      is_matched = true;
      break;
    }

    if (is_matched) continue;

    pushText(nodes, char);
    index += 1;
  }

  return nodes;
}

/**
 * Reads the rich textarea's markdown: bold, italics, code, strikethrough, links (the app's own
 * references among them), bare URLs and line breaks.
 *
 * @param {string} markdown
 * @returns {RichNode[]}
 */
export function parseRichMarkdown(markdown) {
  /** @type {RichNode[]} */
  const nodes = [];
  const lines = markdown.split("\n");
  // A fence takes the line breaks on either side of it.
  let is_after_paste = false;

  for (let index = 0; index < lines.length; index += 1) {
    const fence = readFence(lines, index);

    if (fence) {
      const text = lines
        .slice(index + 1, fence.closing_index)
        .map((line) => (line.startsWith(fence.indent) ? line.slice(fence.indent.length) : line))
        .join("\n");

      const is_paste = fence.marker[0] === "~" && !fence.language && !fence.indent;

      nodes.push(
        is_paste
          ? { type: "paste", text }
          : { type: "codeblock", language: fence.language, indent: fence.indent, text }
      );

      index = fence.closing_index;
      is_after_paste = true;
      continue;
    }

    if (index > 0 && !is_after_paste) nodes.push({ type: "break" });

    is_after_paste = false;

    for (const node of parseInline(lines[index])) {
      if (node.type === "text") pushText(nodes, node.text);
      else nodes.push(node);
    }
  }

  return nodes;
}

/**
 * The fence this line opens, with the line that closes it, or null when it opens none or never
 * closes.
 *
 * @param {string[]} lines
 * @param {number} index
 */
function readFence(lines, index) {
  const opening = lines[index].match(FENCE_OPEN);

  if (!opening) return null;

  const [, indent, marker, language] = opening;

  for (let candidate = index + 1; candidate < lines.length; candidate += 1) {
    const closing = lines[candidate].match(FENCE_CLOSE);

    if (closing && closing[1][0] === marker[0] && closing[1].length >= marker.length) {
      return { indent, marker, language: language.trim(), closing_index: candidate };
    }
  }

  return null;
}

/** @param {string} value */
function escapeMarkdown(value) {
  let escaped = "";

  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    const is_word_inner_underscore =
      char === "_" && isWordChar(value[index - 1]) && isWordChar(value[index + 1]);

    const is_autolink_start = char === "<" && AUTOLINK_PATTERN.test(value.slice(index));
    const is_escaped = (ESCAPABLE.has(char) && !is_word_inner_underscore) || is_autolink_start;

    escaped += is_escaped ? `\\${char}` : char;
  }

  return escaped;
}

/**
 * Adds a node, joining it to the text or the mark of its own kind before it.
 *
 * @param {RichNode[]} into
 * @param {RichNode} node
 */
function pushNode(into, node) {
  if (node.type === "text") {
    pushText(into, node.text);
    return;
  }

  const last = into[into.length - 1];

  if (node.type === "code" && last?.type === "code") {
    into[into.length - 1] = { type: "code", text: `${last.text}${node.text}` };
    return;
  }

  if ("children" in node && last?.type === node.type && "children" in last) {
    for (const child of node.children) pushNode(last.children, child);

    return;
  }

  into.push(node);
}

/**
 * The nodes as markdown can say them: each mark split at its lines, with the spaces at its edges
 * outside it, inside no mark of its own kind, side by side code as one span, and no empty mark or
 * code.
 *
 * @param {RichNode[]} nodes
 * @param {Set<string>} [open_marks]
 * @returns {RichNode[]}
 */
function normalizeNodes(nodes, open_marks = new Set()) {
  /** @type {RichNode[]} */
  const normalized = [];

  for (const node of nodes) {
    if (node.type === "code") {
      if (node.text) pushNode(normalized, node);

      continue;
    }

    if (node.type !== "strong" && node.type !== "em" && node.type !== "s") {
      pushNode(normalized, node);
      continue;
    }

    const children = normalizeNodes(node.children, new Set([...open_marks, node.type]));

    if (open_marks.has(node.type)) {
      for (const child of children) pushNode(normalized, child);

      continue;
    }

    // Split at its line breaks, and at a paste, which stands on lines of its own outside it.
    /** @type {RichNode[][]} */
    const lines = [[]];
    /** @type {RichNode[]} */
    const separators = [];

    for (const child of children) {
      if (child.type === "break" || child.type === "paste" || child.type === "codeblock") {
        separators.push(child);
        lines.push([]);
      } else {
        lines[lines.length - 1].push(child);
      }
    }

    lines.forEach((line, line_index) => {
      if (line_index > 0) pushNode(normalized, separators[line_index - 1]);

      const inner = [...line];
      const first = inner[0];
      let leading = "";
      let trailing = "";

      if (first?.type === "text") {
        leading = first.text.match(/^\s*/)?.[0] ?? "";
        inner[0] = { type: "text", text: first.text.slice(leading.length) };
      }

      const last = inner[inner.length - 1];

      if (last?.type === "text") {
        trailing = last.text.match(/\s*$/)?.[0] ?? "";
        inner[inner.length - 1] = {
          type: "text",
          text: last.text.slice(0, last.text.length - trailing.length)
        };
      }

      const content = inner.filter((child) => child.type !== "text" || child.text);

      pushNode(normalized, { type: "text", text: leading });

      if (content.length) pushNode(normalized, { type: node.type, children: content });

      pushNode(normalized, { type: "text", text: trailing });
    });
  }

  return normalized;
}

/** @param {string} text */
function writeCode(text) {
  const longest_run = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = "`".repeat(longest_run + 1);
  const is_padded =
    text.startsWith("`") ||
    text.endsWith("`") ||
    (text.startsWith(" ") && text.endsWith(" ") && Boolean(text.trim()));

  const pad = is_padded ? " " : "";

  return `${fence}${pad}${text}${pad}${fence}`;
}

/**
 * A fence on lines of its own, its marks longer than any run of the same mark that starts one of
 * its lines, each line at its indent, with a line break before it unless it starts the text and
 * after it unless it ends it. A paste is written in tildes with no language, a code block in
 * backticks.
 *
 * @param {RichNode & { type: "paste" | "codeblock" }} node
 * @param {{ has_before: boolean; has_after: boolean }} edges
 */
function writeFence(node, { has_before, has_after }) {
  const mark = node.type === "paste" ? "~" : "`";
  const language = node.type === "codeblock" ? node.language : "";
  const indent = node.type === "codeblock" ? node.indent : "";
  const runs = node.text.match(mark === "~" ? /^ *~{3,}/gm : /^ *`{3,}/gm) ?? [];
  const fence = mark.repeat(Math.max(3, ...runs.map((run) => run.trim().length + 1)));
  const body = node.text
    .split("\n")
    .map((line) => `${indent}${line}`)
    .join("\n");

  return `${has_before ? "\n" : ""}${indent}${fence}${language}\n${body}\n${indent}${fence}${has_after ? "\n" : ""}`;
}

/** @param {string} href */
function writeHref(href) {
  if (/[\s<>]/.test(href)) return `<${href.replace(/[\\<>]/g, "\\$&")}>`;

  return href.replace(/[\\()]/g, "\\$&");
}

/**
 * The last character a node is written with. Italics end in `_` or `*` and a bracketed bare link in
 * `>`, none of them a letter, so the choices its neighbours make never change what this answers.
 *
 * @param {RichNode} node
 */
function readLastWrittenChar(node) {
  if (node.type === "text") return escapeMarkdown(node.text).slice(-1);
  if (node.type === "break") return "\n";
  if (node.type === "code") return "`";
  if (node.type === "link") return node.isBare ? node.href.slice(-1) : ")";
  // Something follows it, so it ends its closing fence's line.
  if (node.type === "paste" || node.type === "codeblock") return "\n";

  return MARKS[node.type].slice(-1);
}

/**
 * Writes one normalized node between the character before it and everything written after it, the
 * closing marks around it included. Italics touching a letter take `*`, which works inside a word;
 * a bare link that would read differently where it stands is written `<like this>`.
 *
 * @param {RichNode} node
 * @param {{ before: string | undefined; following: string }} context
 * @returns {string}
 */
function writeNode(node, { before, following }) {
  if (node.type === "text") return escapeMarkdown(node.text);
  if (node.type === "break") return "\n";
  if (node.type === "code") return writeCode(node.text);

  if (node.type === "paste" || node.type === "codeblock") {
    return writeFence(node, { has_before: before !== undefined, has_after: following !== "" });
  }

  if (node.type === "link") {
    if (!node.isBare) return `[${escapeMarkdown(node.label)}](${writeHref(node.href)})`;

    const read_as = `${node.href}${following}`.match(URL_PATTERN)?.[0];
    const is_bracketed = isWordChar(before) || before === "<" || read_as !== node.href;

    return is_bracketed ? `<${node.href}>` : node.href;
  }

  let mark = MARKS[node.type];

  if (node.type === "em" && (isWordChar(before) || isWordChar(following[0]))) mark = "*";

  const children = writeNodes(node.children, {
    before: mark.slice(-1),
    following: `${mark}${following}`
  });

  return `${mark}${children}${mark}`;
}

/**
 * Writes normalized nodes from the last to the first, so each knows what follows it.
 *
 * @param {RichNode[]} nodes
 * @param {{ before: string | undefined; following: string }} [context]
 * @returns {string}
 */
function writeNodes(nodes, context = { before: undefined, following: "" }) {
  /** @type {string[]} */
  const written = [];
  let following = context.following;

  for (let index = nodes.length - 1; index >= 0; index -= 1) {
    const before = index > 0 ? readLastWrittenChar(nodes[index - 1]) : context.before;

    written[index] = writeNode(nodes[index], { before, following });
    following = `${written[index]}${following}`;
  }

  return written.join("");
}

/**
 * Writes nodes as the rich textarea's markdown, in one form for each mark.
 *
 * @param {RichNode[]} nodes
 * @returns {string}
 */
export function serializeRichNodes(nodes) {
  return writeNodes(normalizeNodes(nodes));
}

/**
 * A paste's or a code block's text on lines of its own, as its fences stand.
 *
 * @param {RichNode[]} nodes
 * @param {number} index
 * @param {string} text
 */
function writeBlockLines(nodes, index, text) {
  return `${index > 0 ? "\n" : ""}${text}${index < nodes.length - 1 ? "\n" : ""}`;
}

/**
 * The text a person sees: references by the label they show, formatting without its marks, a paste
 * or code block on lines of its own.
 *
 * @param {RichNode[]} nodes
 * @returns {string}
 */
export function readRichVisibleText(nodes) {
  return nodes
    .map((node, index) => {
      if (node.type === "text" || node.type === "code") return node.text;

      if (node.type === "paste" || node.type === "codeblock") {
        return writeBlockLines(nodes, index, node.text);
      }

      if (node.type === "break") return "\n";
      if (node.type === "link") return node.shownLabel ?? node.label;

      return readRichVisibleText(node.children);
    })
    .join("");
}

/**
 * The plain text a copy of what you see writes: as `readRichVisibleText`, but a web link its chip
 * shortens to a host gives its full address.
 *
 * @param {RichNode[]} nodes
 * @returns {string}
 */
export function readRichCopiedText(nodes) {
  return nodes
    .map((node, index) => {
      if (node.type === "text" || node.type === "code") return node.text;

      if (node.type === "paste" || node.type === "codeblock") {
        return writeBlockLines(nodes, index, node.text);
      }

      if (node.type === "break") return "\n";
      if (node.type === "link") return node.isBare ? node.href : (node.shownLabel ?? node.label);

      return readRichCopiedText(node.children);
    })
    .join("");
}

/**
 * The nodes with each link's address replaced by `readHref`'s, as a copy that shares a reference by
 * its web address does; everything else as it was.
 *
 * @param {RichNode[]} nodes
 * @param {(href: string) => string} readHref
 * @returns {RichNode[]}
 */
export function replaceRichLinkHrefs(nodes, readHref) {
  return nodes.map((node) => {
    if (node.type === "link") return { ...node, href: readHref(node.href) };
    if (node.type === "strong" || node.type === "em" || node.type === "s") {
      return { ...node, children: replaceRichLinkHrefs(node.children, readHref) };
    }

    return node;
  });
}

/**
 * The text as typed: formatting as its markdown (bold reads **x**, as a markdown copy has it),
 * characters as they are, never escaped (a_b stays a_b), and a reference as the text it stands for:
 * its item's `text`, a pasted link's address, or the label it shows.
 *
 * @param {RichNode[]} nodes
 * @returns {string}
 */
export function readRichPlainText(nodes) {
  return nodes
    .map((node, index) => {
      if (node.type === "text") return node.text;
      if (node.type === "code") return writeCode(node.text);
      if (node.type === "break") return "\n";
      // Fenced, so the message it is sent in knows it was pasted.
      if (node.type === "paste" || node.type === "codeblock") {
        return writeFence(node, { has_before: index > 0, has_after: index < nodes.length - 1 });
      }

      if (node.type === "link") {
        if (node.plainText !== undefined) return node.plainText;

        return node.isBare ? node.href : (node.shownLabel ?? node.label);
      }

      return `${MARKS[node.type]}${readRichPlainText(node.children)}${MARKS[node.type]}`;
    })
    .join("");
}

/**
 * A rich textarea's text as typed (see `readRichPlainText`), read from its editor when asked, such
 * as when a message is sent, so no keystroke pays for it.
 *
 * @param {{ childNodes: ArrayLike<any> }} element The rich textarea's editor, its bound `element`.
 * @returns {string}
 */
export function readRichTextareaText(element) {
  return readRichPlainText(readRichNodes(element));
}

/** @param {string} value */
export function escapeRichHtml(value) {
  return value.replace(/[&<>"']/g, (char) => {
    const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

    return entities[/** @type {keyof typeof entities} */ (char)];
  });
}

/**
 * The editor's HTML for nodes. A link is drawn by `renderLink`, as a chip; without it, as its
 * label. A paste is drawn by `renderPaste` and a code block by `renderCodeBlock`; without them, as
 * their text.
 *
 * @param {RichNode[]} nodes
 * @param {{
 *   renderLink?: (node: Extract<RichNode, { type: "link" }>) => string;
 *   renderPaste?: (node: Extract<RichNode, { type: "paste" }>) => string;
 *   renderCodeBlock?: (node: Extract<RichNode, { type: "codeblock" }>) => string;
 * }} [options]
 * @returns {string}
 */
export function renderRichHtml(nodes, options = {}) {
  return nodes
    .map((node, index) => {
      if (node.type === "text") return escapeRichHtml(node.text);

      // A code block starts a line of its own, so a break before it draws the blank line it is.
      if (node.type === "break")
        return nodes[index + 1]?.type === "codeblock" ? "<br><br>" : "<br>";
      if (node.type === "code") return `<code>${escapeRichHtml(node.text)}</code>`;
      if (node.type === "link") return options.renderLink?.(node) ?? escapeRichHtml(node.label);

      if (node.type === "paste") {
        return options.renderPaste?.(node) ?? escapeRichHtml(node.text).replace(/\n/g, "<br>");
      }

      if (node.type === "codeblock") {
        return options.renderCodeBlock?.(node) ?? escapeRichHtml(node.text).replace(/\n/g, "<br>");
      }

      return `<${node.type}>${renderRichHtml(node.children, options)}</${node.type}>`;
    })
    .join("");
}

/** @type {Record<string, "strong" | "em" | "s">} */
const TAGS_TO_TYPES = {
  STRONG: "strong",
  B: "strong",
  EM: "em",
  I: "em",
  S: "s",
  STRIKE: "s",
  DEL: "s"
};

/** @param {string} value */
function stripCaretHelpers(value) {
  return value.replace(/​/g, "").replace(/ /g, " ");
}

/** @param {any} node */
function hasContent(node) {
  if (node.nodeType === 3) return Boolean(stripCaretHelpers(node.textContent ?? ""));
  if (node.nodeType !== 1) return false;
  if (node.tagName === "BR" || node.getAttribute("data-markdown")) return true;

  return Array.from(node.childNodes).some(hasContent);
}

/**
 * A code block's text as the editor holds it: its line breaks, whether in its text or <br>, and
 * none of the caret's helpers. The break that ends it only gives its last line a height.
 *
 * @param {any} element
 */
function readCodeBlockText(element) {
  /**
   * @param {any} parent
   * @returns {string}
   */
  function readLines(parent) {
    return Array.from(parent.childNodes)
      .map((/** @type {any} */ child) => {
        if (child.nodeType === 3) return child.textContent ?? "";
        if (child.tagName === "BR") return "\n";

        return child.nodeType === 1 ? readLines(child) : "";
      })
      .join("");
  }

  return stripCaretHelpers(readLines(element)).replace(/\n$/, "");
}

/**
 * Reads the editor's DOM back into nodes: formatting by its tags, a chip by the markdown it holds
 * and the label it shows, lines by breaks and blocks. Lines are read as the browser draws them: a
 * break that closes its block (with nothing after it before the block ends or another begins) makes
 * no line of its own, unless its line is otherwise empty; consecutive block edges make one line. A
 * code block is a block of its own lines, and the line after it starts fresh.
 *
 * @param {{ childNodes: ArrayLike<any> }} element
 * @returns {RichNode[]}
 */
export function readRichNodes(element) {
  /** @type {RichNode[]} */
  const nodes = [];
  const line = { has_content: false, is_drawn: false, is_break_pending: false };

  /** @param {RichNode[]} into */
  function startPendingLine(into) {
    if (!line.is_break_pending) return;

    into.push({ type: "break" });
    line.is_break_pending = false;
    line.has_content = false;
    line.is_drawn = false;
  }

  /**
   * @param {RichNode[]} into
   * @param {RichNode} node
   */
  function addContent(into, node) {
    startPendingLine(into);

    if (node.type === "text") pushText(into, node.text);
    else into.push(node);

    line.has_content = true;
  }

  /**
   * @param {RichNode[]} into
   * @param {boolean} is_closing_break
   */
  function addBreak(into, is_closing_break) {
    if (is_closing_break) {
      if (line.is_break_pending) startPendingLine(into);
      if (!line.has_content) line.is_drawn = true;

      return;
    }

    startPendingLine(into);
    into.push({ type: "break" });
    line.has_content = false;
    line.is_drawn = true;
  }

  function endLine() {
    if (line.has_content || line.is_drawn) line.is_break_pending = true;
  }

  /**
   * @param {any[]} siblings
   * @param {number} index
   * @param {boolean} is_last_at_parent_end
   */
  function isClosingBreakPosition(siblings, index, is_last_at_parent_end) {
    for (const sibling of siblings.slice(index + 1)) {
      if (sibling.nodeType === 1 && BLOCK_TAGS.has(sibling.tagName)) return true;
      if (sibling.nodeType === 1 && sibling.getAttribute("data-rich-codeblock") !== null)
        return true;
      if (hasContent(sibling)) return false;
    }

    return is_last_at_parent_end;
  }

  /**
   * @param {any} node
   * @param {RichNode[]} into
   * @param {boolean} is_at_block_end
   */
  function read(node, into, is_at_block_end) {
    if (node.nodeType === 3) {
      const parts = stripCaretHelpers(node.textContent ?? "").split("\n");

      parts.forEach((part, index) => {
        if (index > 0) addBreak(into, is_at_block_end && index === parts.length - 1 && !part);
        if (part) addContent(into, { type: "text", text: part });
      });

      return;
    }

    if (node.nodeType !== 1) return;

    if (node.getAttribute("data-rich-codeblock") !== null) {
      addContent(into, {
        type: "codeblock",
        language: node.getAttribute("data-language") ?? "",
        indent: node.getAttribute("data-indent") ?? "",
        text: readCodeBlockText(node)
      });

      line.has_content = false;
      line.is_drawn = false;
      return;
    }

    const markdown = node.getAttribute("data-markdown");

    if (markdown) {
      const parsed = parseRichMarkdown(markdown);
      const shown_label = node.getAttribute("data-label");
      const plain_text = node.getAttribute("data-text");

      for (const parsed_node of parsed) {
        if (parsed_node.type === "break") addBreak(into, false);
        else if (parsed_node.type === "link" && parsed.length === 1 && shown_label !== null) {
          /** @type {Extract<RichNode, { type: "link" }>} */
          const chip = { ...parsed_node, shownLabel: shown_label };

          if (plain_text !== null) chip.plainText = plain_text;

          addContent(into, chip);
        } else addContent(into, parsed_node);
      }

      return;
    }

    if (node.tagName === "BR") {
      addBreak(into, is_at_block_end);
      return;
    }

    if (node.tagName === "CODE") {
      addContent(into, { type: "code", text: stripCaretHelpers(node.textContent ?? "") });
      return;
    }

    const type = TAGS_TO_TYPES[node.tagName];

    if (type) {
      /** @type {RichNode[]} */
      const children = [];

      readChildren(node, children, is_at_block_end, false);
      into.push({ type, children });
      return;
    }

    const is_block = BLOCK_TAGS.has(node.tagName);

    if (is_block) endLine();

    readChildren(node, into, is_at_block_end, is_block);

    if (is_block) endLine();
  }

  /**
   * @param {any} parent
   * @param {RichNode[]} into
   * @param {boolean} is_parent_at_block_end
   * @param {boolean} is_block
   */
  function readChildren(parent, into, is_parent_at_block_end, is_block) {
    const children = Array.from(parent.childNodes);

    children.forEach((child, index) => {
      read(
        child,
        into,
        isClosingBreakPosition(children, index, is_block || is_parent_at_block_end)
      );
    });
  }

  readChildren(element, nodes, true, true);

  return nodes;
}

/**
 * Which text becomes a link: `address`, an https:// or http:// address and one starting www.;
 * `domain`, those and a bare domain such as google.com; `none`, no text.
 *
 * @typedef {"address" | "domain" | "none"} RichAutolink
 */

/**
 * The web address `text` starts with, as `autolink` reads one: its link (https:// added to a www.
 * or bare domain) and how much of the text it takes; null when it starts with none.
 *
 * @param {string} text
 * @param {RichAutolink} autolink
 * @returns {{ href: string; length: number } | null}
 */
function matchWebAddress(text, autolink) {
  if (autolink === "none") return null;

  const url = text.match(URL_PATTERN)?.[0];

  if (url) return { href: url, length: url.length };

  const www = text.match(WWW_PATTERN)?.[0];

  if (www) return { href: `https://${www}`, length: www.length };
  if (autolink !== "domain") return null;

  const domain = text.match(DOMAIN_PATTERN)?.[0];

  return domain ? { href: `https://${domain}`, length: domain.length } : null;
}

/**
 * The link typed just before the caret once a space follows it, as its address, how many characters
 * before the caret it replaces and the text after the address among them (closing punctuation and
 * the space); null when the caret follows none.
 *
 * @param {string} text_before_caret
 * @param {RichAutolink} [autolink]
 * @returns {{ href: string; length: number; after: string } | null}
 */
export function matchRichTypedLink(text_before_caret, autolink = "address") {
  const word = text_before_caret.match(TYPED_WORD_PATTERN)?.[1];
  const found = word ? matchWebAddress(word, autolink) : null;

  if (!word || !found) return null;

  const length = word.length + 1;

  return { href: found.href, length, after: text_before_caret.slice(found.length - length) };
}

/**
 * Text split around the web addresses in it that start a word, each a link, as `autolink` reads
 * them.
 *
 * @param {string} text
 * @param {RichAutolink} autolink
 * @returns {RichNode[]}
 */
function splitWebAddresses(text, autolink) {
  /** @type {RichNode[]} */
  const nodes = [];
  let start = 0;

  for (let index = 0; index < text.length; index += 1) {
    if (index > 0 && !/[\s(]/.test(text[index - 1])) continue;

    const found = matchWebAddress(text.slice(index), autolink);

    if (!found) continue;
    if (index > start) nodes.push({ type: "text", text: text.slice(start, index) });

    nodes.push({ type: "link", href: found.href, label: found.href, isBare: true });
    start = index + found.length;
    index = start - 1;
  }

  if (start < text.length) nodes.push({ type: "text", text: text.slice(start) });

  return nodes;
}

/**
 * The nodes with their web addresses as `autolink` reads them: a www. or bare domain in the text
 * becomes a link where it allows one, and a bare link stays text where it allows none. A labeled
 * link, such as an app's reference, stays.
 *
 * @param {RichNode[]} nodes
 * @param {RichAutolink} autolink
 * @returns {RichNode[]}
 */
export function linkRichNodes(nodes, autolink) {
  return nodes.flatMap((node) => {
    if (node.type === "link") {
      return autolink === "none" && node.isBare ? [{ type: "text", text: node.href }] : [node];
    }

    if (node.type === "text")
      return autolink === "none" ? [node] : splitWebAddresses(node.text, autolink);

    if (node.type === "strong" || node.type === "em" || node.type === "s") {
      return [{ ...node, children: linkRichNodes(node.children, autolink) }];
    }

    return [node];
  });
}

/** @param {string} href */
export function isRichWebHref(href) {
  return /^(?:https?:|mailto:)/i.test(href);
}

// Where a site keeps its icon, tried in turn: the path browsers ask for, then the next most common.
// An icon a page names in its HTML can't be read from another site's page, so it isn't looked for.
const FAVICON_PATHS = ["/favicon.ico", "/favicon.png", "/apple-touch-icon.png"];

/**
 * The icons a web address may show by default, to try in turn: its site's own favicon at the paths
 * sites keep one. Asked of the site itself, so no third party sees the links shown. None for
 * anything not a web address.
 *
 * @param {string} href
 * @returns {string[]}
 */
export function readRichLinkIconUrls(href) {
  try {
    const url = new URL(href);

    if (url.protocol !== "https:" && url.protocol !== "http:") return [];

    return FAVICON_PATHS.map((path) => `${url.origin}${path}`);
  } catch {
    return [];
  }
}

// Sites whose icon is one dark mark on a clear background, which a dark page hides. A page cannot
// read another site's image, so these were found by measuring the icon each of 90 common sites
// serves. By host: a site's other hosts may serve another icon (docs.github.com's is purple).
const DARK_FAVICON_HOSTS = [
  "github.com",
  "gist.github.com",
  "nytimes.com",
  "unsplash.com",
  "hub.docker.com",
  "airtable.com"
];

/**
 * A host as the dark icon lists name it: lowercase, without a leading www.
 *
 * @param {string} hostname
 */
function readFaviconHost(hostname) {
  return hostname.toLowerCase().replace(/^www\./, "");
}

/**
 * Whether a web address's site icon sits on a white plate in a dark theme: a dark icon's (Kit's
 * list and the app's own hosts, with or without www.), every site's, or none.
 *
 * @param {string} href
 * @param {{ faviconPlate: "dark" | "all" | "none"; darkFaviconHosts: string[] }} options
 */
export function isRichLinkIconPlated(href, { faviconPlate, darkFaviconHosts }) {
  if (faviconPlate === "none") return false;

  let url;

  try {
    url = new URL(href);
  } catch {
    return false;
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  if (faviconPlate === "all") return true;

  const host = readFaviconHost(url.hostname);

  return (
    DARK_FAVICON_HOSTS.includes(host) ||
    darkFaviconHosts.some((dark_host) => readFaviconHost(dark_host) === host)
  );
}

// The most characters a web address shows as a link: a longer one keeps its start and its end.
const LINK_LABEL_MAX_LENGTH = 60;

/**
 * How a web address shows as a link: its host and path, without its scheme, query, fragment or a
 * closing slash, a longer one shortened in the middle. Anything else shows as it is.
 *
 * @param {string} href
 * @returns {string}
 */
export function readRichLinkLabel(href) {
  let url;

  try {
    url = new URL(href);
  } catch {
    return href;
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") return href;

  let path = url.pathname.replace(/\/$/, "");

  try {
    path = decodeURI(path);
  } catch {
    // A path with a stray % shows encoded.
  }

  const label = `${url.host}${path}`;

  if (label.length <= LINK_LABEL_MAX_LENGTH) return label;

  const kept = LINK_LABEL_MAX_LENGTH - 1;

  return `${label.slice(0, Math.ceil(kept / 2))}…${label.slice(-Math.floor(kept / 2))}`;
}

const INPUT_RULES = [
  { pattern: /\*\*([^*\s](?:[^*]*[^*\s])?)\*\*$/, type: "strong" },
  { pattern: /~~([^~\s](?:[^~]*[^~\s])?)~~$/, type: "s" },
  { pattern: /`([^`]+)`$/, type: "code" },
  { pattern: /(?:^|[^~\p{L}\p{N}])~([^~\s](?:[^~]*[^~\s])?)~$/u, type: "s" },
  { pattern: /(?:^|[^*\p{L}\p{N}])\*([^*\s](?:[^*]*[^*\s])?)\*$/u, type: "em" },
  { pattern: /(?:^|[^_\p{L}\p{N}])_([^_\s](?:[^_]*[^_\s])?)_$/u, type: "em" }
];

/**
 * The formatting a closing mark just typed completes, as the type, the text it wraps and how many
 * characters before the caret it replaces; null when it completes none.
 *
 * @param {string} text_before_caret
 * @returns {{ type: "strong" | "em" | "code" | "s"; text: string; length: number } | null}
 */
export function matchRichInputRule(text_before_caret) {
  for (const rule of INPUT_RULES) {
    const match = text_before_caret.match(rule.pattern);

    if (!match) continue;

    const mark_start = match[0].search(/[*_`~]/);

    return {
      type: /** @type {"strong" | "em" | "code" | "s"} */ (rule.type),
      text: match[1],
      length: match[0].length - mark_start
    };
  }

  return null;
}

/**
 * Whether what was typed after a trigger has ended its query. A space ends it; with `allowSpaces`
 * single spaces stay in it, and a space right after the trigger, two in a row or a line break end
 * it.
 *
 * @param {string} query
 * @param {boolean} is_spaced
 */
function isRichQueryEnded(query, is_spaced) {
  if (!is_spaced) return /\s/.test(query);

  return /^\s|\s\s|[\n\r]/.test(query);
}

/**
 * The trigger the text before the caret opens, with what was typed after it: one at the start of a
 * word, followed by no space, or by single spaces for one that allows them. The one nearest the
 * caret wins; at the same place, the longest. An editor's non-breaking spaces read as spaces, so a
 * search sees the words as typed.
 *
 * @template {{ trigger: string; allowSpaces?: boolean }} T
 * @param {string} text_before_caret
 * @param {T[]} triggers
 * @returns {{ trigger: T; query: string; start: number } | null}
 */
export function findRichTrigger(text_before_caret, triggers) {
  /** @type {{ trigger: T; query: string; start: number } | null} */
  let found = null;

  for (const trigger of triggers) {
    const start = text_before_caret.lastIndexOf(trigger.trigger);

    if (start < 0) continue;

    const preceding = text_before_caret[start - 1];
    const query = text_before_caret.slice(start + trigger.trigger.length).replace(/ /g, " ");

    if (preceding && !/\s/.test(preceding)) continue;
    if (isRichQueryEnded(query, Boolean(trigger.allowSpaces))) continue;

    const is_nearer = !found || start > found.start;
    const is_longer_at_same_place =
      found && start === found.start && trigger.trigger.length > found.trigger.trigger.length;

    if (is_nearer || is_longer_at_same_place) found = { trigger, query, start };
  }

  return found;
}
