import {
  File,
  FileArchive,
  FileBraces,
  FileCode,
  FileMusic,
  FilePlay,
  FileSpreadsheet,
  FileTerminal,
  FileText
} from "@lucide/svelte";

/** @typedef {import("./types.d.ts").ChatAttachment} ChatAttachment */

/**
 * @typedef {"spreadsheet"
 *   | "json"
 *   | "pdf"
 *   | "text"
 *   | "log"
 *   | "code"
 *   | "archive"
 *   | "video"
 *   | "audio"
 *   | "other"} ChatFileKind
 */

// The tint of a file tile's icon block, written out whole so Tailwind keeps every class.
const FILE_KIND_LOOKS = /** @type {const} */ ({
  spreadsheet: { icon: FileSpreadsheet, tint: "bg-green-200 text-green-900" },
  json: { icon: FileBraces, tint: "bg-indigo-200 text-indigo-900" },
  pdf: { icon: FileText, tint: "bg-red-200 text-red-900" },
  text: { icon: FileText, tint: "bg-gray-200 text-gray-900" },
  log: { icon: FileTerminal, tint: "bg-gray-200 text-gray-900" },
  code: { icon: FileCode, tint: "bg-blue-200 text-blue-900" },
  archive: { icon: FileArchive, tint: "bg-purple-200 text-purple-900" },
  video: { icon: FilePlay, tint: "bg-pink-200 text-pink-900" },
  audio: { icon: FileMusic, tint: "bg-teal-200 text-teal-900" },
  other: { icon: File, tint: "bg-gray-200 text-gray-900" }
});

/** @type {Record<string, ChatFileKind>} */
const KIND_BY_EXTENSION = {
  csv: "spreadsheet",
  tsv: "spreadsheet",
  xlsx: "spreadsheet",
  xls: "spreadsheet",
  json: "json",
  jsonl: "json",
  ndjson: "json",
  pdf: "pdf",
  txt: "text",
  md: "text",
  log: "log",
  sql: "code",
  js: "code",
  ts: "code",
  py: "code",
  yaml: "code",
  yml: "code",
  zip: "archive",
  gz: "archive",
  tar: "archive",
  mp4: "video",
  mov: "video",
  webm: "video",
  mp3: "audio",
  wav: "audio"
};

/** @type {Record<string, ChatFileKind>} */
const KIND_BY_TYPE = {
  "text/csv": "spreadsheet",
  "text/tab-separated-values": "spreadsheet",
  "application/json": "json",
  "application/pdf": "pdf",
  "text/plain": "text",
  "text/markdown": "text",
  "application/zip": "archive",
  "application/gzip": "archive"
};

const IMAGE_EXTENSIONS = new Set([
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "avif",
  "svg",
  "bmp",
  "heic"
]);

/** @param {string | undefined} name */
function readExtension(name) {
  const dot = name?.lastIndexOf(".") ?? -1;

  return name && dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

/**
 * Whether an attachment draws as an image: by its MIME type when it has one, otherwise by its
 * name's extension, and an attachment with neither (an image URL alone) is an image.
 *
 * @param {ChatAttachment} attachment
 */
export function isImageAttachment(attachment) {
  if (attachment.type) return attachment.type.startsWith("image/");
  if (attachment.name) return IMAGE_EXTENSIONS.has(readExtension(attachment.name));

  return Boolean(attachment.url);
}

/**
 * How a file that is not an image draws: an icon and tint for its kind, by extension first and MIME
 * type second, and its extension in capitals for the size line.
 *
 * @param {ChatAttachment} attachment
 */
export function readFileLook(attachment) {
  const extension = readExtension(attachment.name);
  const type = attachment.type ?? "";
  let kind = KIND_BY_EXTENSION[extension] ?? KIND_BY_TYPE[type];

  if (!kind && type.startsWith("video/")) kind = "video";
  else if (!kind && type.startsWith("audio/")) kind = "audio";

  return { ...FILE_KIND_LOOKS[kind ?? "other"], extension: extension.toUpperCase() };
}

/**
 * "24 KB", "1.2 MB": a file's size in binary units, one decimal below ten.
 *
 * @param {number} bytes
 */
export function formatFileSize(bytes) {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let unit_index = 0;

  while (value >= 1024 && unit_index < units.length - 1) {
    value /= 1024;
    unit_index += 1;
  }

  const shown = unit_index === 0 || value >= 10 ? String(Math.round(value)) : value.toFixed(1);

  return `${shown} ${units[unit_index]}`;
}

// Unicode's bidirectional controls (embeddings, overrides and isolates), named.
const BIDI_CONTROL_NAMES = {
  "\u202A": "LRE",
  "\u202B": "RLE",
  "\u202C": "PDF",
  "\u202D": "LRO",
  "\u202E": "RLO",
  "\u2066": "LRI",
  "\u2067": "RLI",
  "\u2068": "FSI",
  "\u2069": "PDI"
};

const BIDI_CONTROL_PATTERN = /[\u202A-\u202E\u2066-\u2069]/g;

/**
 * A name split around its bidirectional controls, each one named, so it is drawn as its characters
 * stand rather than reordered: "invoice" RLO "fdp.exe" never reads as a PDF.
 *
 * @param {string} name
 * @returns {({ text: string } | { control: string })[]}
 */
export function splitBidiControls(name) {
  /** @type {({ text: string } | { control: string })[]} */
  const parts = [];
  let start = 0;

  for (const match of name.matchAll(BIDI_CONTROL_PATTERN)) {
    if (match.index > start) parts.push({ text: name.slice(start, match.index) });

    parts.push({
      control: BIDI_CONTROL_NAMES[/** @type {keyof typeof BIDI_CONTROL_NAMES} */ (match[0])]
    });

    start = match.index + 1;
  }

  if (start < name.length) parts.push({ text: name.slice(start) });

  return parts;
}

/**
 * A name with each bidirectional control written out as its name in brackets ([RLO]), for text that
 * can hold no markup, such as an image's alt or a button's label.
 *
 * @param {string} name
 */
export function writeBidiControls(name) {
  return name.replace(
    BIDI_CONTROL_PATTERN,
    (control) => `[${BIDI_CONTROL_NAMES[/** @type {keyof typeof BIDI_CONTROL_NAMES} */ (control)]}]`
  );
}
