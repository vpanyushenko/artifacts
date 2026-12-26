import type { Component } from "svelte";

/** Which side of the conversation a message sits on: `start` is the other party, `end` is you. */
export type ChatSide = "start" | "end";

/** `bubble` wraps the content in a tinted card; `plain` lets it run the full width. */
export type ChatMessageVariant = "bubble" | "plain";

/**
 * A file shown under a message or in the composer before it is sent: an image as a thumbnail, any
 * other file (CSV, JSON, PDF, ...) as a tile with its kind, name and size.
 */
export type ChatAttachment = {
  id: string;
  /** Image source: a URL or an object URL for a file that has not been uploaded yet. */
  url?: string;
  alt?: string;
  /** Opens the full image, or the file, in a new tab when set. */
  href?: string;
  /** The file's name, shown on its tile; its extension picks the tile's icon. */
  name?: string;
  /** MIME type. `image/*` draws a thumbnail and anything else a tile; without it, the name decides. */
  type?: string;
  /** Size in bytes, shown on a file's tile. */
  size?: number;
  /** Not saved: dimmed, ringed and badged in red, and read as not saved. */
  isFailed?: boolean;
  /** Why it was not saved, in the app's words: what its failed mark says on focus and hover. */
  failedReason?: string;
};

/**
 * `failed` is marked in the danger color, on the call and on a group holding it. A `refused` call
 * never ran and broke nothing, so it stays gray and a group holding it keeps its check.
 */
export type ChatToolCallStatus = "running" | "done" | "stopped" | "refused" | "failed";

/** One named value shown when a tool call is expanded, such as an argument the assistant sent. */
export type ChatToolCallField = {
  name: string;
  value: string;
  /**
   * Draws the value as text that wraps between words, such as a refusal's reason; output stays
   * monospace.
   */
  prose?: boolean;
};

/** One tool call, as ChatToolCall shows it and a ChatToolCallGroup lists it. */
export type ChatToolCallItem = {
  id: string;
  label: string;
  status: ChatToolCallStatus;
  /**
   * Short text at the right of the expanded header, such as an HTTP method. A group's summary
   * counts its calls by this.
   */
  meta?: string;
  /** One monospace line under the header, such as a request path. */
  code?: string;
  /**
   * What the code line is, which its Copy is named for: "command" names it Copy command. Default is
   * `"code"`
   */
  codeLabel?: string;
  fields?: ChatToolCallField[];
};

/** One count in a group's summary: how many calls of a kind, and the word for that many. */
export type ChatToolCallCount = {
  /** Tells the counts apart, so each keeps its place and rolls as it changes. */
  kind: string;
  count: number;
  word: string;
};

/** How ChatResponse shows tool calls: each with the reasoning, one chip per run of them, or none. */
export type ChatToolCallsMode = "each" | "grouped" | "hidden";

/**
 * One piece of an assistant's response, in the order it arrived. Text is the answer itself;
 * reasoning and tool calls are the work behind it. A `key` keeps a piece drawn as it is while the
 * response streams, such as a stretch of text by where it starts; without one, its place counts.
 */
export type ChatResponseSegment =
  | { type: "text"; content: string; key?: string }
  | { type: "reasoning"; content: string; key?: string }
  /** Questions the assistant asked, shown in every mode so the history says what was answered. */
  | { type: "questions"; questions: string[]; key?: string }
  | ({ type: "tool" } & ChatToolCallItem);

/**
 * A piece of the app's own (a decision line, a watch, a welcome-back card), with a type of its own,
 * drawn where it stands by ChatResponse's `segment` snippet in every mode. Like text, it splits a
 * run of tool calls.
 */
export type ChatResponseOwnSegment = { type: string; key: string };

/** A run of tool calls in a row, as ChatResponse's grouped mode shows it in one chip. */
export type ChatToolCallRun = {
  /** The run's first call's id, so it keeps its key as calls join it. */
  key: string;
  calls: ChatToolCallItem[];
  /** More calls may join it: the last run while its response runs. */
  isRunning: boolean;
  /** Its response has ended, so no call in it still runs. */
  isFinished: boolean;
};

/** How a response ended when it did not simply finish; shown in every reasoning mode. */
export type ChatResponseOutcome = "stopped" | "failed" | "interrupted" | "continued";

/** How a response ended, in the app's own words and with its icon. */
export type ChatResponseOutcomeNote = {
  label: string;
  icon?: Component<{ class?: string }>;
};
