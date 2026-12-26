/**
 * The files a paste carries. A text paste carries none and passes through to its field.
 *
 * @param {ClipboardEvent} event
 * @returns {File[]}
 */
export function readPastedFiles(event) {
  return Array.from(event.clipboardData?.items ?? [])
    .filter((item) => item.kind === "file")
    .map((item) => item.getAsFile())
    .filter((file) => file !== null);
}

/**
 * Whether a drag carries files, so its target lets them drop as a copy.
 *
 * @param {DragEvent} event
 */
export function isFileDrag(event) {
  return Boolean(event.dataTransfer?.types.includes("Files"));
}

/**
 * A file name no longer than `limit` characters: a longer one keeps its start and its end with the
 * extension, joined by an ellipsis (very-lo…name.png).
 *
 * @param {string} name
 * @param {number} limit
 */
export function shortenFileName(name, limit) {
  if (name.length <= limit) return name;

  const extension = /\.[^.\s]{1,8}$/.exec(name)?.[0] ?? "";
  const end_length = Math.max(extension.length + 4, Math.floor((limit - 1) / 2));
  const start_length = Math.max(1, limit - 1 - end_length);

  return `${name.slice(0, start_length)}…${name.slice(name.length - end_length)}`;
}

/**
 * A file name split where a line too narrow for it is cut: the start, which gives way to an
 * ellipsis, and the ending it always keeps, the extension and a few characters before it.
 *
 * @param {string} name
 * @returns {[string, string]}
 */
export function splitFileNameEnding(name) {
  const extension = /\.[^.\s]{1,8}$/.exec(name)?.[0] ?? "";
  const end_length = Math.min(name.length, Math.max(extension.length + 4, 12));

  return [name.slice(0, name.length - end_length), name.slice(name.length - end_length)];
}
