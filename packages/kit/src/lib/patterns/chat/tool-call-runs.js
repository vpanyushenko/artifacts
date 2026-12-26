/** @typedef {import("./types.d.ts").ChatToolCallItem} ChatToolCallItem */
/** @typedef {import("./types.d.ts").ChatResponseSegment} ChatResponseSegment */
/** @typedef {import("./types.d.ts").ChatResponseOwnSegment} ChatResponseOwnSegment */

/**
 * @template {ChatResponseOwnSegment} [Own=ChatResponseOwnSegment] Default is
 *   `ChatResponseOwnSegment`
 * @typedef {{
 *       kind: "segment";
 *       segment: Extract<ChatResponseSegment, { type: "text" | "questions" }> | Own;
 *       key: string;
 *     }
 *   | { kind: "run"; calls: ChatToolCallItem[]; key: string }} ToolCallRunItem
 */

const KIT_SEGMENT_TYPES = new Set(["text", "reasoning", "questions", "tool"]);

/**
 * Whether a segment is one of the app's own, which its `segment` snippet draws.
 *
 * @template {ChatResponseOwnSegment} Own
 * @param {ChatResponseSegment | Own} segment
 * @returns {segment is Own}
 */
export function isOwnSegment(segment) {
  return !KIT_SEGMENT_TYPES.has(segment.type);
}

/**
 * A segment's key: its own, a tool call's id, else its place.
 *
 * @param {ChatResponseSegment | ChatResponseOwnSegment} segment
 * @param {number} index
 */
export function readSegmentKey(segment, index) {
  if ("id" in segment && segment.type === "tool") return segment.id;

  return ("key" in segment && segment.key) || `segment-${index}`;
}

// Counted on a call and on any group holding it, in this order. Only `failed` is marked red: a
// refused call never ran and broke nothing.
export const MARKED_TOOL_CALL_STATUSES = /** @type {const} */ (["refused", "failed"]);

/** @param {string} word @param {number} count */
function pluralizeWord(word, count) {
  if (count === 1) return word;
  if (/(s|x|z|ch|sh)$/.test(word)) return `${word}es`;
  if (/[^aeiou]y$/.test(word)) return `${word.slice(0, -1)}ies`;

  return `${word}s`;
}

/**
 * The calls counted by meta, in the order each first appears, each with its word for that count:
 * read together, "5 searches · 2 reads · 1 find".
 *
 * @param {ChatToolCallItem[]} calls
 * @returns {import("./types.d.ts").ChatToolCallCount[]}
 */
export function countToolCallsByMeta(calls) {
  /** @type {Map<string, number>} */
  const counts = new Map();

  for (const call of calls) {
    const kind = (call.meta ?? "step").toLowerCase();

    counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }

  return [...counts].map(([kind, count]) => ({ kind, count, word: pluralizeWord(kind, count) }));
}

/**
 * `[{ status: "refused", count: 1 }, { status: "failed", count: 1 }]`: the refused and failed
 * calls, refused first, or none when every call went through.
 *
 * @param {ChatToolCallItem[]} calls
 */
export function countMarkedToolCalls(calls) {
  return MARKED_TOOL_CALL_STATUSES.map((status) => ({
    status,
    count: calls.filter((call) => call.status === status).length
  })).filter(({ count }) => count > 0);
}

/**
 * "1 refused · 1 failed", or an empty string when every call went through.
 *
 * @param {ChatToolCallItem[]} calls
 */
export function describeMarkedToolCalls(calls) {
  return countMarkedToolCalls(calls)
    .map(({ status, count }) => `${count} ${status}`)
    .join(" · ");
}

/**
 * A response as grouped mode shows it: text, questions and the app's own segments in order, and
 * each run of tool calls between them as one item. Reasoning is hidden there, so it never splits a
 * run.
 *
 * @template {ChatResponseOwnSegment} Own
 * @param {(ChatResponseSegment | Own)[]} segments
 * @returns {ToolCallRunItem<Own>[]}
 */
export function groupToolCallRuns(segments) {
  /** @type {ToolCallRunItem<Own>[]} */
  const items = [];

  segments.forEach((segment, index) => {
    const last = items[items.length - 1];

    if (isOwnSegment(segment)) {
      items.push({ kind: "segment", segment, key: readSegmentKey(segment, index) });
    } else if (segment.type === "tool") {
      if (last?.kind === "run") last.calls.push(segment);
      else items.push({ kind: "run", calls: [segment], key: `run-${segment.id}` });
    } else if (segment.type === "questions" || (segment.type === "text" && segment.content)) {
      items.push({ kind: "segment", segment, key: readSegmentKey(segment, index) });
    }
  });

  return items;
}

/**
 * GroupToolCallRuns that hands back each item as it was while it holds the same: a run while its
 * calls are the same calls, a segment while it is the same segment. Each streamed word makes the
 * segments anew, and runs worked out again from them handed every chip new calls; kept, only the
 * run whose call changed, and the text that grew, draw again.
 *
 * @template {ChatResponseOwnSegment} Own
 * @returns {(segments: (ChatResponseSegment | Own)[]) => ToolCallRunItem<Own>[]}
 */
export function keepToolCallRuns() {
  /** @type {Map<string, ToolCallRunItem<Own>>} */
  let kept = new Map();

  return (segments) => {
    /** @type {Map<string, ToolCallRunItem<Own>>} */
    const next = new Map();
    const items = groupToolCallRuns(segments).map((item) => {
      const was = kept.get(item.key);
      const is_same =
        was?.kind === "run" && item.kind === "run"
          ? was.calls.length === item.calls.length &&
            was.calls.every((call, index) => call === item.calls[index])
          : was?.kind === "segment" && item.kind === "segment" && was.segment === item.segment;

      const shown = was && is_same ? was : item;

      next.set(item.key, shown);
      return shown;
    });

    kept = next;
    return items;
  };
}
