import type { Component } from "svelte";
import type { ShortcutConfig } from "../shortcuts/shortcuts.svelte.js";

/** One of a command's own choices, which the palette lists in place of the commands. */
export type CommandChoice = {
  label: string;
  action: () => void;
  /** The value it has now: marked, and highlighted when the list opens. */
  isCurrent?: boolean;
  /** More words typing finds it by. */
  keywords?: string;
  icon?: Component<{ class?: string }>;
  iconUrl?: string;
};

export type Command = {
  /**
   * Without `keys`, stands for the command registered without keys under the same `id`: it is
   * listed once, on this row.
   */
  id?: string;
  label: string;
  /** What the command does. A command with `choices` opens them instead. */
  action?: () => void;
  /**
   * Picking the command lists these in place of the commands, under its name: a list that typed
   * words filter, or a function asked again with each query, such as a search for issues. Esc or
   * Backspace on an empty query goes back to the commands.
   */
  choices?: CommandChoice[] | ((query: string) => CommandChoice[] | Promise<CommandChoice[]>);
  /** The search field's placeholder in the command's choices. */
  choicesPlaceholder?: string;
  category?: string;
  shortcut?: string;
  /** Shows these keys, and stands for the shortcut registered with them: it is listed once. */
  keys?: string;
  /** More words the search finds the command by, such as "theme" for Appearance. */
  keywords?: string;
  /** Listed before you type. Once any command is, the others appear only when you search. */
  isSuggested?: boolean;
  href?: string;
  /** Listed and run above a dialog too. A command without it belongs to the page. */
  isGlobal?: boolean;
  /**
   * The element the command acts on. Above a dialog or drawer, a command whose element sits
   * inside it is in reach there, as a registered one is.
   */
  getElement?: () => Element | null | undefined;
  /** False for a command the layer the palette opened over leaves out of reach. */
  isInReach?: boolean;
  /** An icon before the label, as on a sidebar item. */
  icon?: Component<{ class?: string }>;
  /** A logo or avatar before the label, by URL, as on a Button. Wins over `icon`. */
  iconUrl?: string;
  defaultConfig?: ShortcutConfig;
};

export type ListedCommand = Command & {
  is_registered?: boolean;
  is_standing_for_registered?: boolean;
  is_ask?: boolean;
  is_current?: boolean;
};
