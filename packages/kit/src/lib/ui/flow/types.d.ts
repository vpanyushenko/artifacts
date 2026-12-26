/**
 * The health a node or edge shows. Green is live, blue is the system working, amber needs the user,
 * red is broken, gray is deliberately set aside (an excluded version, a placeholder).
 */
export type FlowTone = "live" | "working" | "attention" | "failed" | "muted";

/** One health line on a node, optionally with a progress bar and a detail line under it. */
export interface FlowStatus {
  label: string;
  tone: FlowTone;
  progress?: { done: number; total: number };
  /** A muted line under the progress bar, such as "0 of 7 files · since Oct 14". */
  detail?: string;
}

/** A plain text line under a node's title. */
export interface FlowLine {
  text: string;
  isMono?: boolean;
}

/**
 * - `data`: something records sit in (a source, an input view, the output schema, a metric).
 * - `step`: something that processes records (a script, a join).
 * - `gap`: something nothing processes yet, drawn dashed.
 * - `empty`: a dashed, non-interactive placeholder such as "Nothing reads this view yet".
 * - `loading`: a skeleton holding the node's place while its data streams in.
 */
export type FlowNodeVariant = "data" | "step" | "gap" | "empty" | "loading";

export interface FlowNode {
  id: string;
  title: string;
  /** Small text above the title naming what kind of thing this is: "Base view", "Runs". */
  eyebrow?: string;
  isTitleMono?: boolean;
  lines?: (string | FlowLine)[];
  /** Field names, listed monospaced (an output schema). */
  fields?: string[];
  statuses?: FlowStatus[];
  /** A last muted line inviting the click: "View all versions →". */
  footer?: string;
  variant?: FlowNodeVariant;
  /** Draws the node as a stack of cards: several things folded into one. */
  isStack?: boolean;
  /** Renders the node as a real anchor instead of firing `onnodeclick`. */
  href?: string;
}

export interface FlowColumn {
  id: string;
  nodes: FlowNode[];
  /**
   * What this column shows in the compact layout, where a row fits two nodes side by side. Give it
   * when the column can hold more than two; edges to nodes it leaves out are not drawn.
   */
  compactNodes?: FlowNode[];
  /** Relative width in the wide layout. Defaults to 1. */
  width?: number;
}

export interface FlowEdge {
  from: string;
  to: string;
  tone: FlowTone;
  /** Draws the edge dashed: a connection that is not running yet. */
  isPending?: boolean;
}
