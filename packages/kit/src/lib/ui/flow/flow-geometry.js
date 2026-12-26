/** @typedef {{ left: number; top: number; width: number; height: number }} FlowBox */

// Edges entering the same node fan out by this much each, never further than a third of the node's
// smaller side, so several inputs stay distinguishable without missing the node.
const FAN_STEP = 10;

/**
 * The nodes a column draws in a layout. The compact layout fits two nodes to a row, so a column
 * that can grow past two gives its own short list.
 *
 * @param {import("./types.d.ts").FlowColumn} column
 * @param {"wide" | "compact"} layout
 */
export function resolveColumnNodes(column, layout) {
  return layout === "compact" && column.compactNodes ? column.compactNodes : column.nodes;
}

/**
 * How far each edge's end moves along its target's side, keyed `from:to`, so the edges entering one
 * node arrive side by side instead of on one point.
 *
 * @param {import("./types.d.ts").FlowEdge[]} edges
 * @param {Map<string, FlowBox>} boxes
 */
export function resolveEdgeSpread(edges, boxes) {
  /** @type {Map<string, import("./types.d.ts").FlowEdge[]>} */
  const by_target = new Map();

  for (const edge of edges) {
    const incoming = by_target.get(edge.to);

    if (incoming) incoming.push(edge);
    else by_target.set(edge.to, [edge]);
  }

  /** @type {Map<string, number>} */
  const spread = new Map();

  for (const [target, incoming] of by_target) {
    const box = boxes.get(target);
    const limit = box ? Math.min(box.width, box.height) / 3 : 0;
    const ordered = [...incoming].sort(
      (a, b) => (boxes.get(a.from)?.top ?? 0) - (boxes.get(b.from)?.top ?? 0)
    );

    ordered.forEach((edge, index) => {
      const offset = (index - (ordered.length - 1) / 2) * FAN_STEP;

      spread.set(`${edge.from}:${edge.to}`, Math.max(-limit, Math.min(limit, offset)));
    });
  }

  return spread;
}

/**
 * A curve leaving `from` and entering `to`: right side to left side in the wide layout, bottom to
 * top in the compact one.
 *
 * @param {FlowBox} from
 * @param {FlowBox} to
 * @param {"wide" | "compact"} layout
 * @param {number} spread
 */
export function resolveEdgePath(from, to, layout, spread = 0) {
  if (layout === "wide") {
    const x1 = from.left + from.width;
    const y1 = from.top + from.height / 2;
    const x2 = to.left;
    const y2 = to.top + to.height / 2 + spread;
    const dx = (x2 - x1) / 2;

    return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
  }

  const x1 = from.left + from.width / 2;
  const y1 = from.top + from.height;
  const x2 = to.left + to.width / 2 + spread;
  const y2 = to.top;
  const dy = (y2 - y1) / 2;

  return `M ${x1} ${y1} C ${x1} ${y1 + dy}, ${x2} ${y2 - dy}, ${x2} ${y2}`;
}
