/**
 * @typedef {((event: KeyboardEvent) => void)
 *   | {
 *       onkeydown: (event: KeyboardEvent) => void;
 *       onkeyup: (event: KeyboardEvent) => void;
 *     }} ShortcutHandler
 */

/**
 * @typedef {{
 *   key: string;
 *   ctrl?: boolean;
 *   shift?: boolean;
 *   alt?: boolean;
 *   meta?: boolean;
 *   isGlobal?: boolean;
 * }} LegacyShortcutConfig
 */

/**
 * `keywords` are more words the ⌘K palette finds it by besides its description, such as the old
 * name of a page that was renamed.
 *
 * @typedef {{
 *   keys: string;
 *   handler?: ShortcutHandler;
 *   action?: () => void;
 *   description?: string;
 *   keywords?: string;
 *   group?: string;
 *   href?: string;
 *   icon?: import("svelte").Component<{ class?: string }>;
 *   iconUrl?: string;
 *   allowInInput?: boolean;
 *   repeatable?: boolean;
 *   enabled?: ShortcutEnabled;
 *   isGlobal?: boolean;
 *   getElement?: () => Element | null | undefined;
 * }} ShortcutDefinition
 */

/**
 * Whether a registration acts and is listed: a boolean read once, or a function read each time the
 * registry decides, so a registration that turns off and on keeps its place. A function that reads
 * `$state` is followed by an open palette, whose rows go and come back as it changes.
 *
 * @typedef {boolean | (() => boolean)} ShortcutEnabled
 */

/** @typedef {LegacyShortcutConfig | ShortcutDefinition} ShortcutConfig */

/**
 * A command the palette lists and searches but no key runs, such as the tenth project after nine
 * bound to ⌃1–⌃9. It takes its place among the shortcuts in the order it was registered, and is
 * found by its `keywords` as well as its description.
 *
 * @typedef {{
 *   keys?: undefined;
 *   id?: string;
 *   description: string;
 *   keywords?: string;
 *   action: () => void;
 *   enabled?: ShortcutEnabled;
 *   group?: string;
 *   href?: string;
 *   icon?: import("svelte").Component<{ class?: string }>;
 *   iconUrl?: string;
 *   isGlobal?: boolean;
 *   getElement?: () => Element | null | undefined;
 * }} CommandDefinition
 */

/** @typedef {CommandDefinition & { order: number }} RegisteredCommand */

/**
 * One row the command palette lists: a described shortcut with an action, or a command without
 * keys, which has no `keys`.
 *
 * @typedef {{
 *   keys?: string;
 *   id?: string;
 *   label: string;
 *   keywords?: string;
 *   category: string;
 *   action: () => void;
 *   href?: string;
 *   icon?: import("svelte").Component<{ class?: string }>;
 *   iconUrl?: string;
 *   isGlobal?: boolean;
 *   isInReach?: boolean;
 * }} ShortcutCommand
 */

/**
 * @typedef {{
 *   steps: string[];
 *   meta: boolean;
 *   ctrl: boolean;
 *   alt: boolean;
 *   shift: boolean;
 *   hasModifiers: boolean;
 * }} ParsedShortcut
 */

/**
 * @typedef {{
 *   id: string;
 *   default_id: string;
 *   default_keys: string;
 *   default_config: ShortcutConfig;
 *   config: ShortcutConfig;
 *   parsed: ParsedShortcut;
 *   onkeydown: (event: KeyboardEvent) => void;
 *   onkeyup?: (event: KeyboardEvent) => void;
 *   allow_in_input: boolean;
 *   repeatable: boolean;
 *   is_global: boolean;
 *   get_element?: () => Element | null | undefined;
 *   pressed: boolean;
 *   pressed_code?: string;
 *   blocked: boolean;
 *   blocked_entries?: Set<unknown>;
 *   override_target: boolean;
 *   override_token?: object;
 *   description?: string;
 *   keywords?: string;
 *   group?: string;
 *   href?: string;
 *   icon?: import("svelte").Component<{ class?: string }>;
 *   iconUrl?: string;
 *   command_action?: () => void;
 *   order?: number;
 * }} RegisteredShortcut
 */

import { dev } from "$app/env";
import { untrack } from "svelte";
import { findTopLayer } from "../../utils/overlay-stack.js";

export const SHORTCUT_STORAGE_KEY = "tg-shortcuts";
// The keys a person chose, by the default keys of the shortcut they changed.
export const SHORTCUT_KEYS_STORAGE_KEY = "tg-shortcut-keys";

/**
 * The keys a registration answers now, as written.
 *
 * @param {RegisteredShortcut} entry
 */
function readEntryKeys(entry) {
  return "keys" in entry.config ? entry.config.keys : entry.default_keys;
}

/** @returns {Record<string, string>} */
function readSavedShortcutKeys() {
  try {
    const stored = globalThis.localStorage?.getItem(SHORTCUT_KEYS_STORAGE_KEY);

    return stored ? JSON.parse(stored) : {};
  } catch {
    return {};
  }
}

/**
 * @param {Record<string, string>} saved_keys
 * @returns {boolean} Whether storage took it; when full or blocked, the change lasts until reload.
 */
function writeSavedShortcutKeys(saved_keys) {
  try {
    if (Object.keys(saved_keys).length) {
      globalThis.localStorage?.setItem(SHORTCUT_KEYS_STORAGE_KEY, JSON.stringify(saved_keys));
    } else {
      globalThis.localStorage?.removeItem(SHORTCUT_KEYS_STORAGE_KEY);
    }

    return true;
  } catch {
    return false;
  }
}

const SEQUENCE_TIMEOUT_MS = 1000;

// Dev-only flag. SvelteKit's `dev` is true in development and false in production builds, and works
// across bundlers without a Vite-specific environment lookup.
const IS_DEV = dev;

const BROWSER_RESERVED = new Set([
  "meta+j",
  "meta+t",
  "meta+w",
  "meta+n",
  "meta+q",
  "meta+l",
  "meta+r",
  "meta+shift+t",
  "meta+shift+n",
  "meta+shift+w",
  "ctrl+t",
  "ctrl+w",
  "ctrl+n",
  "ctrl+l",
  "ctrl+r",
  "ctrl+shift+t",
  "ctrl+shift+n",
  "ctrl+shift+w"
]);

/** @type {Record<string, string>} */
const SHIFTED_KEY_BASES = {
  "~": "`",
  "!": "1",
  "@": "2",
  "#": "3",
  $: "4",
  "%": "5",
  "^": "6",
  "&": "7",
  "*": "8",
  "(": "9",
  ")": "0",
  _: "-",
  "+": "=",
  "{": "[",
  "}": "]",
  "|": "\\",
  ":": ";",
  '"': "'",
  "<": ",",
  ">": ".",
  "?": "/"
};

export const IS_MAC =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || "");

/** @param {string} key */
function normalizeKey(key) {
  if (key === " ") return "space";

  const normalized = key.toLowerCase();

  if (normalized === "esc") return "escape";
  if (normalized === "spacebar") return "space";

  return normalized;
}

/** @param {string} keys */
function normalizeKeys(keys) {
  return keys.trim().toLowerCase().split(/\s+/).filter(Boolean).join(" ");
}

/**
 * @param {ShortcutConfig} config
 * @param {boolean} [is_mac]
 * @returns {string} Platform-resolved shortcut identity, e.g. "ctrl+shift+s" or "g a".
 */
export function normalizeConfig(config, is_mac = IS_MAC) {
  const parsed = parseShortcut(config, is_mac);

  if (parsed.steps.length === 2) return parsed.steps.join(" ");

  const parts = [];

  if (parsed.ctrl) parts.push("ctrl");
  if (parsed.meta) parts.push("meta");
  if (parsed.shift) parts.push("shift");
  if (parsed.alt) parts.push("alt");

  parts.push(parsed.steps[0]);
  return parts.join("+");
}

/**
 * @param {ShortcutConfig} config
 * @param {boolean} [is_mac]
 * @returns {ParsedShortcut}
 */
export function parseShortcut(config, is_mac = IS_MAC) {
  if ("key" in config) {
    const normalized_key = normalizeKey(config.key);
    const shifted_base = SHIFTED_KEY_BASES[normalized_key];

    return {
      steps: [shifted_base || normalized_key],
      meta: config.meta === true,
      ctrl: config.ctrl === true,
      alt: config.alt === true,
      shift: config.shift === true || shifted_base !== undefined,
      hasModifiers: Boolean(config.meta || config.ctrl || config.alt || config.shift)
    };
  }

  const normalized = normalizeKeys(config.keys);

  if (!normalized) throw new Error("Shortcut keys cannot be empty.");

  const steps = normalized.split(" ");

  if (steps.length > 2) {
    throw new Error(`Shortcut sequences support exactly two keys: "${config.keys}".`);
  }

  if (steps.length === 2) {
    if (steps.some((step) => step !== "+" && step.includes("+"))) {
      throw new Error(`Shortcut sequences cannot include modifiers: "${config.keys}".`);
    }

    return {
      steps: steps.map(normalizeKey),
      meta: false,
      ctrl: false,
      alt: false,
      shift: false,
      hasModifiers: false
    };
  }

  const step = steps[0];
  let parts = step.split("+");

  if (step === "+") parts = ["+"];
  else if (step.endsWith("++")) parts = [...step.slice(0, -2).split("+"), "+"];

  const key = parts.pop();

  if (!key || parts.some((part) => !part)) {
    throw new Error(`Shortcut must include a key: "${config.keys}".`);
  }

  const modifiers = new Set(parts);
  const supported_modifiers = new Set(["mod", "meta", "ctrl", "alt", "shift"]);
  const unsupported = [...modifiers].find((modifier) => !supported_modifiers.has(modifier));

  if (unsupported) {
    throw new Error(`Unsupported shortcut modifier "${unsupported}" in "${config.keys}".`);
  }

  const mod = modifiers.has("mod");
  const normalized_key = normalizeKey(key);
  const shifted_base = SHIFTED_KEY_BASES[normalized_key];

  return {
    steps: [shifted_base || normalized_key],
    meta: modifiers.has("meta") || (mod && is_mac),
    ctrl: modifiers.has("ctrl") || (mod && !is_mac),
    alt: modifiers.has("alt"),
    shift: modifiers.has("shift") || shifted_base !== undefined,
    hasModifiers: modifiers.size > 0
  };
}

/** @type {Record<string, string>} */
const KEY_LABELS = {
  escape: "Esc",
  enter: "↵",
  tab: "Tab",
  space: "Space",
  arrowup: "↑",
  arrowdown: "↓",
  arrowleft: "←",
  arrowright: "→",
  home: "Home",
  end: "End",
  pageup: "PgUp",
  pagedown: "PgDn"
};

// Mac keycaps print these as glyphs; other keyboards print their names.
/** @type {Record<string, { symbol: string; name: string }>} */
const EDITING_KEY_LABELS = {
  backspace: { symbol: "⌫", name: "Backspace" },
  delete: { symbol: "⌦", name: "Delete" }
};

/**
 * @param {string} key
 * @param {boolean} use_symbols
 */
function formatKey(key, use_symbols) {
  const editing_label = EDITING_KEY_LABELS[key];

  if (editing_label) return use_symbols ? editing_label.symbol : editing_label.name;
  if (KEY_LABELS[key]) return KEY_LABELS[key];

  return key === "\\" || key === "`" ? key : key.toUpperCase();
}

/**
 * @param {ShortcutConfig | string} config
 * @param {boolean} [is_mac]
 * @returns {string}
 */
export function formatShortcut(config, is_mac = IS_MAC) {
  const resolved_config =
    typeof config === "string" ? /** @type {ShortcutDefinition} */ ({ keys: config }) : config;

  const parsed = parseShortcut(resolved_config, is_mac);

  if (parsed.steps.length === 2) {
    return parsed.steps.map((step) => formatKey(step, is_mac)).join(" then ");
  }

  const use_symbols = "key" in resolved_config || is_mac;
  const key = formatKey(parsed.steps[0], use_symbols);

  if (use_symbols) {
    const parts = [];

    // Apple's order, the one every Mac menu writes: ⌃⌥⇧⌘.
    if (parsed.ctrl) parts.push("⌃");
    if (parsed.alt) parts.push("⌥");
    if (parsed.shift) parts.push("⇧");
    if (parsed.meta) parts.push("⌘");

    parts.push(key);
    return parts.join("");
  }

  const parts = [];

  // Windows' order, which Linux text follows too: Win, Ctrl, Alt, Shift.
  if (parsed.meta) parts.push("Win");
  if (parsed.ctrl) parts.push("Ctrl");
  if (parsed.alt) parts.push("Alt");
  if (parsed.shift) parts.push("Shift");

  parts.push(key);
  return parts.join("+");
}

/**
 * @param {ShortcutConfig} config
 * @param {boolean} [is_mac]
 * @returns {boolean}
 */
export function isBrowserReserved(config, is_mac = IS_MAC) {
  return BROWSER_RESERVED.has(normalizeConfig(config, is_mac));
}

const UNTYPED_INPUT_TYPES = new Set([
  "checkbox",
  "radio",
  "range",
  "color",
  "file",
  "button",
  "submit",
  "reset",
  "image"
]);

/** @param {KeyboardEvent} event */
export function isTextInputTarget(event) {
  const event_target = event.target;
  /** @type {HTMLElement | null} */
  let target = null;

  if (typeof HTMLElement !== "undefined" && event_target instanceof HTMLElement)
    target = event_target;
  else if (
    typeof document !== "undefined" &&
    typeof HTMLElement !== "undefined" &&
    document.activeElement instanceof HTMLElement
  )
    target = document.activeElement;

  if (!target) return false;
  if (target.isContentEditable) return true;
  // A spinbutton takes typed values too, as a TimeInput's hour, minute and AM/PM parts do.
  if (["textbox", "spinbutton"].includes(target.getAttribute("role") ?? "")) return true;

  const tag = target.tagName;

  // An input nothing is typed into (a switch, a checkbox, a slider) lets keys through, as a button
  // does.
  if (tag === "INPUT") {
    return !UNTYPED_INPUT_TYPES.has(/** @type {HTMLInputElement} */ (target).type);
  }

  return tag === "TEXTAREA" || tag === "SELECT";
}

/**
 * The layer a key press lands in: Kit's topmost dialog, sheet, menu or palette, else the last
 * `aria-modal` element a page opened without Kit. Null while the page itself has the keyboard.
 * Kit's own dialogs (`data-tg-layer`) count only through the layer stack, which they leave as they
 * start closing, so one fading out never holds the page's keys.
 *
 * @returns {{ element: Element | undefined } | null}
 */
export function findKeyboardLayer() {
  const layer = findTopLayer();

  if (layer || typeof document === "undefined") return layer;

  const modals = document.querySelectorAll('[aria-modal="true"]:not([data-tg-layer])');

  return modals.length ? { element: modals[modals.length - 1] } : null;
}

/**
 * Whether a shortcut may run while `layer` is open: always on the page, above any layer when it is
 * global, and otherwise only when the element it was registered from sits inside that layer, as a
 * drawer's own Save button does. A page's shortcuts never reach past a layer, modifiers or not.
 *
 * @param {RegisteredShortcut} entry
 * @param {{ element: Element | undefined } | null} layer
 */
function isEntryInLayer(entry, layer) {
  if (!layer || entry.is_global) return true;

  const element = entry.get_element?.();

  return Boolean(element && layer.element?.contains(element));
}

/**
 * @param {ShortcutHandler | undefined} handler
 * @returns {{
 *   onkeydown: (event: KeyboardEvent) => void;
 *   onkeyup?: (event: KeyboardEvent) => void;
 * }}
 */
function resolveHandler(handler) {
  if (!handler) throw new Error("A shortcut handler is required.");
  if (typeof handler === "function") return { onkeydown: handler };

  return { onkeydown: handler.onkeydown, onkeyup: handler.onkeyup };
}

/**
 * @param {KeyboardEvent} event
 * @param {string} expected_key
 * @param {boolean} allow_shift_alias
 */
function eventKeyMatches(event, expected_key, allow_shift_alias = false) {
  const actual_key = normalizeKey(event.key);

  if (actual_key === expected_key) return true;

  return allow_shift_alias && event.shiftKey && SHIFTED_KEY_BASES[actual_key] === expected_key;
}

/**
 * @param {KeyboardEvent} event
 * @param {string} expected_key
 */
function sequenceStepMatches(event, expected_key) {
  if (event.metaKey || event.ctrlKey || event.altKey) return false;

  const actual_key = normalizeKey(event.key);

  if (actual_key !== expected_key) return false;

  return !event.shiftKey || SHIFTED_KEY_BASES[actual_key] !== undefined;
}

/**
 * @param {KeyboardEvent} event
 * @param {ParsedShortcut} parsed
 */
function modifiersMatch(event, parsed) {
  return (
    event.metaKey === parsed.meta &&
    event.ctrlKey === parsed.ctrl &&
    event.altKey === parsed.alt &&
    event.shiftKey === parsed.shift
  );
}

/**
 * Whether one key press is a shortcut's keys, matched as the registry matches them. A two-key
 * sequence is never one press.
 *
 * @param {KeyboardEvent} event
 * @param {string} keys
 */
export function isShortcutPress(event, keys) {
  /** @type {ParsedShortcut} */
  let parsed;

  try {
    parsed = parseShortcut({ keys });
  } catch {
    return false;
  }

  if (parsed.steps.length !== 1) return false;
  if (!eventKeyMatches(event, parsed.steps[0], parsed.shift)) return false;
  if (parsed.hasModifiers || parsed.shift) return modifiersMatch(event, parsed);
  if (event.metaKey || event.ctrlKey || event.altKey) return false;

  return !event.shiftKey || SHIFTED_KEY_BASES[normalizeKey(event.key)] !== undefined;
}

/** @param {KeyboardEvent} event */
function consume(event) {
  event.preventDefault();
}

/**
 * Keys left out or left undefined, so a list can give keys to only some of its commands.
 *
 * @param {ShortcutConfig | CommandDefinition} config
 * @returns {config is CommandDefinition}
 */
function isCommandDefinition(config) {
  return !("key" in config) && config.keys === undefined;
}

/** @param {ShortcutEnabled | undefined} enabled */
function readEnabled(enabled) {
  return typeof enabled === "function" ? enabled() !== false : enabled !== false;
}

/** @param {RegisteredShortcut} entry */
function isEntryEnabled(entry) {
  return entry.blocked || !("keys" in entry.config) || readEnabled(entry.config.enabled);
}

export class ShortcutRegistry {
  /**
   * @param {boolean} [is_mac]
   * @param {() => number} [now]
   */
  constructor(is_mac = IS_MAC, now = () => Date.now()) {
    this.is_mac = is_mac;
    this.now = now;
    /** @type {RegisteredShortcut[]} */
    this.entries = [];
    /** @type {RegisteredCommand[]} */
    this.commands = [];
    // One count across shortcuts and keyless commands, so the palette lists both in the order
    // they were registered.
    this.registration_count = 0;
    /** @type {Set<() => void>} */
    this.listeners = new Set();
    /** @type {string | null} */
    this.pending_sequence_key = null;
    /** @type {RegisteredShortcut[]} */
    this.pending_sequence_entries = [];
    this.pending_sequence_at = 0;
    /** @type {Record<string, string>} */
    this.saved_keys = readSavedShortcutKeys();
    // Old palette bindings already moved in this session, stored or not: never moved twice.
    /** @type {Set<string>} */
    this.adopted_palette_ids = new Set();
  }

  /**
   * The keys `config` answers now: the ones a person saved for its default keys, or the default. A
   * shortcut held down keeps its default when the saved keys are a two-key sequence.
   *
   * @param {ShortcutConfig} config
   * @param {boolean} [is_held]
   * @returns {{ id: string; config: ShortcutConfig; parsed: ParsedShortcut }}
   */
  resolveSavedKeys(config, is_held = false) {
    /** @type {string | undefined} */
    let saved = this.saved_keys[normalizeConfig(config, this.is_mac)];

    if (saved && is_held && parseShortcut({ keys: saved }, this.is_mac).steps.length === 2) {
      saved = undefined;
    }

    if (!saved) {
      return {
        id: normalizeConfig(config, this.is_mac),
        config,
        parsed: parseShortcut(config, this.is_mac)
      };
    }

    const {
      key: _key,
      meta: _meta,
      ctrl: _ctrl,
      shift: _shift,
      alt: _alt,
      ...rest
    } = /** @type {Record<string, unknown>} */ (config);

    const saved_config = /** @type {ShortcutConfig} */ ({ ...rest, keys: saved });

    return {
      id: normalizeConfig(saved_config, this.is_mac),
      config: saved_config,
      parsed: parseShortcut(saved_config, this.is_mac)
    };
  }

  /**
   * Saves `keys` for the shortcut whose default keys are `default_keys`, or forgets the saved keys
   * when `keys` is null, then re-keys every registration of that shortcut. Refused for a shortcut
   * held down when `keys` is a two-key sequence: it takes one press.
   *
   * @param {string} default_keys
   * @param {string | null} keys
   * @returns {{ is_applied: boolean; is_stored: boolean }}
   */
  saveShortcutKeys(default_keys, keys) {
    const default_id = normalizeConfig({ keys: default_keys }, this.is_mac);
    const is_sequence = keys !== null && parseShortcut({ keys }, this.is_mac).steps.length === 2;
    const is_held = this.entries.some(
      (entry) => entry.default_id === default_id && Boolean(entry.onkeyup)
    );

    if (is_sequence && is_held) return { is_applied: false, is_stored: false };

    const is_default = keys !== null && normalizeConfig({ keys }, this.is_mac) === default_id;
    const { [default_id]: _previous, ...rest } = this.saved_keys;

    this.saved_keys = keys === null || is_default ? rest : { ...rest, [default_id]: keys };

    const is_stored = writeSavedShortcutKeys(this.saved_keys);

    this.rekeyEntries(new Set([default_id]));

    return { is_applied: true, is_stored };
  }

  /**
   * Re-keys the registrations whose default identity is in `default_ids`, and forgets a sequence in
   * progress, which began on keys that may no longer be theirs.
   *
   * @param {Set<string>} default_ids
   */
  rekeyEntries(default_ids) {
    for (const entry of this.entries) {
      if (!default_ids.has(entry.default_id) || entry.override_target || entry.blocked) continue;

      const resolved = this.resolveSavedKeys(entry.default_config, Boolean(entry.onkeyup));

      entry.id = resolved.id;
      entry.config = resolved.config;
      entry.parsed = resolved.parsed;
    }

    this.pending_sequence_key = null;
    this.pending_sequence_entries = [];
    this.notify();
  }

  /**
   * @param {string} default_keys
   * @param {string} keys
   * @returns {boolean} False when refused.
   */
  setShortcutKeys(default_keys, keys) {
    return this.saveShortcutKeys(default_keys, keys).is_applied;
  }

  /**
   * The keys the shortcut with `default_keys` answers now.
   *
   * @param {string} default_keys
   */
  readShortcutKeys(default_keys) {
    try {
      const default_id = normalizeConfig({ keys: default_keys }, this.is_mac);
      const entry = this.entries.find(
        (candidate) =>
          candidate.default_id === default_id && !candidate.override_target && !candidate.blocked
      );

      if (entry) return readEntryKeys(entry);

      return this.saved_keys[default_id] ?? default_keys;
    } catch {
      return default_keys;
    }
  }

  /** @param {string} default_keys */
  resetShortcutKeys(default_keys) {
    this.saveShortcutKeys(default_keys, null);
  }

  /** Re-reads the saved keys, as when another tab changed them. */
  reloadSavedShortcutKeys() {
    const previous = this.saved_keys;
    const next = readSavedShortcutKeys();

    this.saved_keys = next;
    this.rekeyEntries(new Set([...Object.keys(previous), ...Object.keys(next)]));
  }

  /**
   * Every described shortcut once, by its default keys, with the keys it answers now.
   *
   * @returns {{
   *   defaultKeys: string;
   *   keys: string;
   *   description: string;
   *   group: string;
   *   isChanged: boolean;
   *   isHeld: boolean;
   * }[]}
   */
  listShortcuts() {
    /** @type {Map<string, RegisteredShortcut>} */
    const by_default = new Map();

    for (const entry of this.entries) {
      if (!entry.description || entry.override_target || entry.blocked) continue;
      if (!by_default.has(entry.default_id)) by_default.set(entry.default_id, entry);
    }

    return [...by_default.values()].map((entry) => {
      const keys = readEntryKeys(entry);

      return {
        defaultKeys: entry.default_keys,
        keys,
        description: entry.description ?? "",
        group: entry.group || "General",
        isChanged: entry.id !== entry.default_id,
        isHeld: Boolean(entry.onkeyup)
      };
    });
  }

  /**
   * The description of the other shortcut that already answers `keys`, or null.
   *
   * @param {string} default_keys
   * @param {string} keys
   */
  findShortcutConflict(default_keys, keys) {
    const default_id = normalizeConfig({ keys: default_keys }, this.is_mac);
    const target_id = normalizeConfig({ keys }, this.is_mac);
    const conflict = this.entries.find(
      (entry) =>
        entry.description &&
        !entry.override_target &&
        !entry.blocked &&
        entry.default_id !== default_id &&
        entry.id === target_id
    );

    return conflict?.description ?? null;
  }

  /**
   * Moves keys the old palette saved per command, for commands that name their default keys, into
   * the saved keys by those defaults, and forgets the old record.
   *
   * TODO(shortcut-palette-bindings-move): remove once Kit releases carrying this have been out for
   * three months (AGENT_TODO.md).
   *
   * @param {{ id?: string; defaultConfig?: ShortcutConfig }[]} commands
   */
  adoptPaletteBindings(commands) {
    /** @type {Record<string, LegacyShortcutConfig>} */
    let bindings = {};

    try {
      const stored = globalThis.localStorage?.getItem(SHORTCUT_STORAGE_KEY);

      bindings = stored ? JSON.parse(stored) : {};
    } catch {
      return;
    }

    /** @type {Record<string, LegacyShortcutConfig>} */
    const remaining = { ...bindings };

    for (const command of commands) {
      const binding = command.id ? bindings[command.id] : undefined;

      if (!command.id || !binding || !command.defaultConfig) continue;

      const default_id = normalizeConfig(command.defaultConfig, this.is_mac);

      // Moved already, or changed since by a person (a reset included), the old keys never come
      // back; the current saved keys are stored before the old record is forgotten.
      if (this.adopted_palette_ids.has(command.id) || this.saved_keys[default_id] !== undefined) {
        if (writeSavedShortcutKeys(this.saved_keys)) delete remaining[command.id];

        continue;
      }

      const { is_applied, is_stored } = this.saveShortcutKeys(
        normalizeConfig(command.defaultConfig, this.is_mac),
        normalizeConfig(binding, this.is_mac)
      );

      if (is_applied) this.adopted_palette_ids.add(command.id);

      // Kept until the move is stored, so a full storage loses nothing.
      if (is_applied && is_stored) delete remaining[command.id];
    }

    if (Object.keys(remaining).length === Object.keys(bindings).length) return;

    try {
      if (Object.keys(remaining).length) {
        globalThis.localStorage?.setItem(SHORTCUT_STORAGE_KEY, JSON.stringify(remaining));
      } else {
        globalThis.localStorage?.removeItem(SHORTCUT_STORAGE_KEY);
      }
    } catch {
      // The old record stays and is read again, harmlessly, next time.
    }
  }

  /**
   * @param {RegisteredShortcut} entry
   * @returns {() => void}
   */
  addEntry(entry) {
    entry.order = this.registration_count++;
    this.entries.push(entry);
    this.notify();

    let disposed = false;

    return () => {
      if (disposed) return;

      disposed = true;

      const index = this.entries.indexOf(entry);

      if (index === -1) return;

      this.entries.splice(index, 1);
      this.notify();
    };
  }

  notify() {
    for (const listener of this.listeners) listener();
  }

  /** @param {() => void} listener */
  subscribe(listener) {
    this.listeners.add(listener);
    listener();
    return () => this.listeners.delete(listener);
  }

  /**
   * @param {ShortcutConfig | CommandDefinition} config
   * @param {ShortcutHandler} [handler]
   * @returns {() => void}
   */
  register(config, handler) {
    if (isCommandDefinition(config)) return this.registerCommand(config);

    const config_handler = "keys" in config ? config.handler : undefined;
    const config_action = "keys" in config ? config.action : undefined;
    const resolved_handler = resolveHandler(handler || config_handler || config_action);
    const resolved = this.resolveSavedKeys(config, Boolean(resolved_handler.onkeyup));
    const parsed = resolved.parsed;

    if (parsed.steps.length === 2 && resolved_handler.onkeyup) {
      throw new Error("Shortcut sequences do not support onkeyup handlers.");
    }

    const is_legacy = "key" in config;
    /** @type {RegisteredShortcut} */
    const entry = {
      id: resolved.id,
      default_id: normalizeConfig(config, this.is_mac),
      default_keys: "keys" in config ? config.keys : normalizeConfig(config, this.is_mac),
      default_config: config,
      config: resolved.config,
      parsed,
      onkeydown: resolved_handler.onkeydown,
      onkeyup: resolved_handler.onkeyup,
      allow_in_input: is_legacy ? parsed.hasModifiers : config.allowInInput === true,
      repeatable: is_legacy ? !resolved_handler.onkeyup : config.repeatable === true,
      is_global: config.isGlobal === true,
      get_element: is_legacy ? undefined : config.getElement,
      pressed: false,
      blocked: false,
      override_target: false,
      description: is_legacy ? undefined : config.description,
      keywords: is_legacy ? undefined : config.keywords,
      group: is_legacy ? undefined : config.group,
      href: is_legacy ? undefined : config.href,
      icon: is_legacy ? undefined : config.icon,
      iconUrl: is_legacy ? undefined : config.iconUrl,
      command_action: is_legacy ? undefined : config.action
    };

    // Dev-only collision heads-up. Same-key entries LIFO-stack: the newest active one wins and the
    // previous is restored when this registration disposes (scope shadowing). This is intentional
    // for a page shortcut shadowing a same-key global, but an accidental global overlap usually is
    // not — surface it in dev so it is caught early. Never logs in production.
    if (IS_DEV) {
      // Untracked: an `enabled` function read here would tie the caller's effect to another
      // registration's state, and registering again would move this one to the end.
      const collides = untrack(() =>
        this.entries.some((existing) => existing.id === entry.id && this.isEntryActive(existing))
      );

      if (collides) {
        // prettier-ignore
        console.warn(`[tglow-ui] shortcut "${entry.id}" is already registered and active. The new registration will shadow it while mounted (LIFO) and restore it on unmount. If this overlap is unintended, choose distinct keys.`);
      }
    }

    return this.addEntry(entry);
  }

  /**
   * @param {CommandDefinition} config
   * @returns {() => void}
   */
  registerCommand(config) {
    if (!config.description) throw new Error("A command without keys needs a description to list.");
    if (!config.action) throw new Error("A command without keys needs an action.");

    /** @type {RegisteredCommand} */
    const command = {
      id: config.id,
      description: config.description,
      keywords: config.keywords,
      action: config.action,
      enabled: config.enabled,
      group: config.group,
      href: config.href,
      icon: config.icon,
      iconUrl: config.iconUrl,
      isGlobal: config.isGlobal,
      getElement: config.getElement,
      order: this.registration_count++
    };

    this.commands.push(command);
    this.notify();

    let disposed = false;

    return () => {
      if (disposed) return;

      disposed = true;

      const index = this.commands.indexOf(command);

      if (index === -1) return;

      this.commands.splice(index, 1);
      this.notify();
    };
  }

  /**
   * Temporarily move the currently active source binding to a new shortcut. The source shortcut is
   * muted without deleting its registration and is restored when the returned disposer runs.
   *
   * @param {ShortcutConfig} source_config
   * @param {ShortcutConfig} target_config
   * @param {ShortcutHandler} [fallback_handler]
   * @returns {() => void}
   */
  override(source_config, target_config, fallback_handler) {
    const source_id = normalizeConfig(source_config, this.is_mac);
    const matching_entries = untrack(() =>
      this.entries.filter((entry) => entry.id === source_id && isEntryEnabled(entry))
    );

    if (matching_entries.some((entry) => entry.blocked)) {
      throw new Error(`Shortcut "${source_id}" is already overridden.`);
    }

    // An override target belongs to its original source command. It must remain available when a
    // different command happens to use that target key as its own source identity.
    const source_entries = matching_entries.filter(
      (entry) => !entry.blocked && !entry.override_target
    );

    const source_entry = source_entries[source_entries.length - 1];

    const resolved_handler = source_entry
      ? { onkeydown: source_entry.onkeydown, onkeyup: source_entry.onkeyup }
      : resolveHandler(fallback_handler);

    const target_parsed = parseShortcut(target_config, this.is_mac);

    if (target_parsed.steps.length === 2 && resolved_handler.onkeyup) {
      throw new Error("Shortcut sequences do not support onkeyup handlers.");
    }

    const target_is_legacy = "key" in target_config;
    const override_token = {};
    /** @type {RegisteredShortcut} */
    const blocker = {
      id: source_id,
      default_id: source_id,
      default_keys: source_id,
      default_config: source_config,
      config: source_config,
      parsed: parseShortcut(source_config, this.is_mac),
      onkeydown: () => {},
      allow_in_input: true,
      repeatable: false,
      is_global: false,
      pressed: false,
      blocked: true,
      blocked_entries: new Set(source_entries),
      override_target: false,
      override_token
    };

    /** @type {boolean} */
    let allow_in_input;
    /** @type {boolean} */
    let repeatable;

    if (source_entry) {
      allow_in_input = source_entry.allow_in_input;
      repeatable = source_entry.repeatable;
    } else if (target_is_legacy) {
      allow_in_input = target_parsed.hasModifiers;
      repeatable = !resolved_handler.onkeyup;
    } else {
      allow_in_input = target_config.allowInInput === true;
      repeatable = target_config.repeatable === true;
    }

    /** @type {RegisteredShortcut} */
    const target = {
      id: normalizeConfig(target_config, this.is_mac),
      default_id: normalizeConfig(target_config, this.is_mac),
      default_keys: normalizeConfig(target_config, this.is_mac),
      default_config: target_config,
      config: target_config,
      parsed: target_parsed,
      onkeydown: resolved_handler.onkeydown,
      onkeyup: resolved_handler.onkeyup,
      allow_in_input,
      repeatable,
      is_global: source_entry?.is_global ?? source_config.isGlobal === true,
      get_element:
        source_entry?.get_element ??
        ("keys" in source_config ? source_config.getElement : undefined),
      pressed: false,
      blocked: false,
      override_target: true,
      override_token,
      description:
        source_entry?.description ??
        ("keys" in source_config ? source_config.description : undefined),
      group: source_entry?.group ?? ("keys" in source_config ? source_config.group : undefined),
      href: source_entry?.href ?? ("keys" in source_config ? source_config.href : undefined),
      icon: source_entry?.icon ?? ("keys" in source_config ? source_config.icon : undefined),
      iconUrl:
        source_entry?.iconUrl ?? ("keys" in source_config ? source_config.iconUrl : undefined),
      command_action:
        source_entry?.command_action ?? ("keys" in source_config ? source_config.action : undefined)
    };

    const dispose_blocker = this.addEntry(blocker);
    const dispose_target = this.addEntry(target);

    return () => {
      dispose_target();
      dispose_blocker();
    };
  }

  /**
   * Apply a set of overrides as one transaction. If any override fails, restore every shortcut
   * changed earlier in the batch before rethrowing the original error.
   *
   * @param {{
   *   sourceConfig: ShortcutConfig;
   *   targetConfig: ShortcutConfig;
   *   fallbackHandler?: ShortcutHandler;
   * }[]} definitions
   * @returns {() => void}
   */
  overrideBatch(definitions) {
    /** @type {(() => void)[]} */
    const disposers = [];

    try {
      for (const definition of definitions) {
        disposers.push(
          this.override(
            definition.sourceConfig,
            definition.targetConfig,
            definition.fallbackHandler
          )
        );
      }
    } catch (error) {
      for (let index = disposers.length - 1; index >= 0; index--) {
        disposers[index]();
      }

      throw error;
    }

    return () => {
      for (let index = disposers.length - 1; index >= 0; index--) {
        disposers[index]();
      }
    };
  }

  /** @param {ShortcutConfig} config */
  unregister(config) {
    const id = normalizeConfig(config, this.is_mac);
    const override_tokens = new Set(
      this.entries
        .filter((entry) => entry.id === id && entry.override_token)
        .map((entry) => entry.override_token)
    );

    let removed = false;

    for (let i = this.entries.length - 1; i >= 0; i--) {
      const entry = this.entries[i];

      if (
        entry.id !== id &&
        (!entry.override_token || !override_tokens.has(entry.override_token))
      ) {
        continue;
      }

      this.entries.splice(i, 1);
      removed = true;
    }

    if (removed) this.notify();

    return removed;
  }

  /** @param {ShortcutConfig} config */
  has(config) {
    const id = normalizeConfig(config, this.is_mac);

    return this.entries.some((entry) => entry.id === id && this.isEntryActive(entry));
  }

  /**
   * @param {ShortcutConfig} source_config
   * @param {ShortcutConfig} target_config
   */
  hasOverride(source_config, target_config) {
    const source_id = normalizeConfig(source_config, this.is_mac);
    const target_id = normalizeConfig(target_config, this.is_mac);

    return this.entries.some((blocker) => {
      if (blocker.id !== source_id || !blocker.blocked || !blocker.override_token) return false;

      return this.entries.some(
        (target) =>
          target.id === target_id &&
          target.override_target &&
          target.override_token === blocker.override_token
      );
    });
  }

  getDescribed() {
    return this.getDescribedEntries().map((entry) => {
      return {
        keys: "keys" in entry.config ? entry.config.keys : entry.id,
        description: entry.description || "",
        group: entry.group || "General"
      };
    });
  }

  // Shortcuts and keyless commands in the order they were registered. A shortcut keeps the place
  // its keys were first registered at, as before, even while a later registration shadows it.
  /**
   * @param {{ element: Element | undefined } | null} [layer] The layer the palette opened over.
   * @returns {ShortcutCommand[]}
   */
  getCommands(layer = null) {
    /** @type {Map<string, number>} */
    const first_order_by_id = new Map();

    for (const entry of this.entries) {
      if (!first_order_by_id.has(entry.id)) first_order_by_id.set(entry.id, entry.order ?? 0);
    }

    const shortcut_commands = this.getDescribedEntries(layer)
      .filter((entry) => entry.command_action)
      .map((entry) => ({
        order: first_order_by_id.get(entry.id) ?? 0,
        command: {
          keys: "keys" in entry.config ? entry.config.keys : entry.id,
          label: entry.description || "",
          keywords: entry.keywords,
          category: entry.group || "General",
          action: /** @type {() => void} */ (entry.command_action),
          href: entry.href,
          icon: entry.icon,
          iconUrl: entry.iconUrl,
          isGlobal: entry.is_global,
          isInReach: isEntryInLayer(entry, layer)
        }
      }));

    const keyless_commands = this.commands
      .filter((command) => readEnabled(command.enabled))
      .map((command) => ({
        order: command.order,
        command: {
          id: command.id,
          label: command.description,
          keywords: command.keywords,
          category: command.group || "General",
          action: command.action,
          href: command.href,
          icon: command.icon,
          iconUrl: command.iconUrl,
          isGlobal: command.isGlobal === true,
          // Like a shortcut: in reach on the page, above any layer when global, and inside the layer
          // it was registered from.
          isInReach:
            layer === null ||
            command.isGlobal === true ||
            Boolean(command.getElement?.() && layer.element?.contains(command.getElement() ?? null))
        }
      }));

    return [...shortcut_commands, ...keyless_commands]
      .sort((a, b) => a.order - b.order)
      .map(({ command }) => command);
  }

  /**
   * The registration each set of keys reaches, with a description. Above `layer`, that is the one
   * its keys reach there; keys that reach nothing there keep the page's registration, out of
   * reach.
   *
   * @param {{ element: Element | undefined } | null} [layer]
   */
  getDescribedEntries(layer = null) {
    const ids = new Set(this.entries.map((entry) => entry.id));
    /** @type {RegisteredShortcut[]} */
    const active_entries = [];

    for (const id of ids) {
      const entry =
        this.findActiveEntry(id, layer) ?? (layer ? this.findActiveEntry(id, null) : undefined);

      if (entry) active_entries.push(entry);
    }

    return active_entries.filter((entry) => entry.description);
  }

  /**
   * @param {string} id
   * @param {{ element: Element | undefined } | null} layer
   */
  findActiveEntry(id, layer) {
    for (let i = this.entries.length - 1; i >= 0; i--) {
      const entry = this.entries[i];

      if (entry.id === id && this.isEntryActive(entry, layer)) return entry;
    }

    return undefined;
  }

  /**
   * Whether `entry` is the registration its keys reach: the newest enabled one, among those `layer`
   * leaves in reach when a layer is open, so a global shortcut a page shadows still answers above a
   * dialog.
   *
   * @param {RegisteredShortcut} entry
   * @param {{ element: Element | undefined } | null} [layer]
   */
  isEntryActive(entry, layer = null) {
    if (entry.blocked || !isEntryEnabled(entry)) return false;

    const blocked_entries = new Set();
    let source_identity_blocked = false;

    for (const candidate of this.entries) {
      if (candidate.id !== entry.id || !candidate.blocked || !isEntryEnabled(candidate)) continue;

      // An override owns the source identity for its full lifetime, including registrations that
      // mount after the override. Override targets remain eligible so another command can reuse an
      // identity that the first override intentionally freed.
      source_identity_blocked = true;

      if (!entry.override_target) return false;

      for (const blocked_entry of candidate.blocked_entries || []) {
        blocked_entries.add(blocked_entry);
      }
    }

    if (blocked_entries.has(entry)) return false;

    for (let i = this.entries.length - 1; i >= 0; i--) {
      const candidate = this.entries[i];

      if (candidate.id !== entry.id || candidate.blocked || !isEntryEnabled(candidate)) continue;
      if (source_identity_blocked && !candidate.override_target) continue;
      if (blocked_entries.has(candidate)) continue;
      if (!isEntryInLayer(candidate, layer)) continue;

      return candidate === entry;
    }

    return false;
  }

  /**
   * When a key came in: the event's own time, so a long task between two keys of a sequence never
   * stretches the gap between them. The clock stands in for an event without one.
   *
   * @param {KeyboardEvent} event
   */
  readKeyTime(event) {
    return typeof event.timeStamp === "number" && event.timeStamp > 0
      ? event.timeStamp
      : this.now();
  }

  /** @param {KeyboardEvent} event */
  handleKeyDown(event) {
    // Chrome's autofill dispatches keydown and keyup events that carry no key.
    if (typeof event.key !== "string") return false;

    const key = normalizeKey(event.key);

    if (["shift", "meta", "control", "alt"].includes(key)) return false;

    const in_input = isTextInputTarget(event);
    const layer = findKeyboardLayer();

    if (
      this.pending_sequence_key !== null &&
      !(event.repeat && key === this.pending_sequence_key)
    ) {
      const pending_key = this.pending_sequence_key;
      const pending_entries = this.pending_sequence_entries;
      const is_fresh = this.readKeyTime(event) - this.pending_sequence_at <= SEQUENCE_TIMEOUT_MS;

      this.pending_sequence_key = null;
      this.pending_sequence_entries = [];

      if (is_fresh && !in_input && !event.repeat) {
        let is_still_armed = false;

        for (const entry of pending_entries) {
          if (!this.isEntryActive(entry, layer) || !isEntryInLayer(entry, layer)) continue;
          if (entry.parsed.steps.length !== 2 || entry.parsed.steps[0] !== pending_key) continue;

          is_still_armed = true;

          if (!sequenceStepMatches(event, entry.parsed.steps[1])) continue;

          consume(event);
          entry.onkeydown(event);
          return true;
        }

        // A key that follows a sequence's first and completes none belongs to the sequence: "g c"
        // with no "g c" runs nothing, never "c". Esc still cancels as it always does, a key held
        // with a modifier is a shortcut of its own, and a sequence removed or re-keyed in between
        // was cancelled, so its key is free again.
        if (
          is_still_armed &&
          key !== "escape" &&
          !event.metaKey &&
          !event.ctrlKey &&
          !event.altKey
        ) {
          consume(event);
          return true;
        }
      }
    }

    if (!in_input && !event.repeat) {
      const sequence_ids = new Set();
      /** @type {RegisteredShortcut[]} */
      const sequence_entries = [];

      for (let i = this.entries.length - 1; i >= 0; i--) {
        const entry = this.entries[i];

        if (!this.isEntryActive(entry, layer) || !isEntryInLayer(entry, layer)) continue;
        if (entry.parsed.steps.length !== 2) continue;
        if (!sequenceStepMatches(event, entry.parsed.steps[0])) continue;
        if (sequence_ids.has(entry.id)) continue;

        sequence_ids.add(entry.id);
        sequence_entries.push(entry);
      }

      if (sequence_entries.length > 0) {
        this.pending_sequence_key = key;
        this.pending_sequence_entries = sequence_entries;
        this.pending_sequence_at = this.readKeyTime(event);
      }
    }

    for (let i = this.entries.length - 1; i >= 0; i--) {
      const entry = this.entries[i];

      // A shortcut a layer covers is out of reach, so an older one in reach can still answer.
      if (!this.isEntryActive(entry, layer) || !isEntryInLayer(entry, layer)) continue;
      if (entry.parsed.steps.length !== 1) continue;
      if (!eventKeyMatches(event, entry.parsed.steps[0], entry.parsed.shift)) continue;

      if (entry.parsed.hasModifiers || entry.parsed.shift) {
        if (!modifiersMatch(event, entry.parsed)) continue;
      } else {
        if (event.metaKey || event.ctrlKey || event.altKey) continue;
        if (event.shiftKey && SHIFTED_KEY_BASES[key] === undefined) continue;
      }

      // Once an active entry matches the physical key combination, it owns that combination. A
      // blocked repeat or input event must not fall through to an older registration underneath.
      if (in_input && !entry.allow_in_input) return false;
      if (event.repeat && !entry.repeatable) {
        consume(event);
        return true;
      }

      if (entry.onkeyup) {
        if (entry.pressed) return false;

        entry.pressed = true;
        entry.pressed_code = event.code || undefined;
      }

      consume(event);
      entry.onkeydown(event);
      return true;
    }

    return false;
  }

  /** @param {KeyboardEvent} event */
  handleKeyUp(event) {
    if (typeof event.key !== "string") return false;

    const key = normalizeKey(event.key);

    for (let i = this.entries.length - 1; i >= 0; i--) {
      const entry = this.entries[i];

      if (!entry.onkeyup || !entry.pressed) continue;
      if (entry.parsed.steps.length !== 1) continue;

      const logical_key_matches =
        entry.parsed.steps[0] === key || SHIFTED_KEY_BASES[entry.parsed.steps[0]] === key;

      const release_matches = entry.pressed_code
        ? event.code === entry.pressed_code
        : logical_key_matches;

      if (!release_matches) continue;

      entry.pressed = false;
      entry.pressed_code = undefined;
      consume(event);
      entry.onkeyup(event);
      return true;
    }

    return false;
  }
}

export const shortcutRegistry = new ShortcutRegistry();

/**
 * Every described shortcut once, named by the default keys the app gave it, with the keys it
 * answers now and whether a person changed them.
 */
export function listShortcuts() {
  return shortcutRegistry.listShortcuts();
}

/**
 * Saves `keys` for the shortcut whose default keys are `defaultKeys`, kept in this browser. Saving
 * the default keys forgets the change.
 *
 * @param {string} defaultKeys
 * @param {string} keys
 */
export function setShortcutKeys(defaultKeys, keys) {
  return shortcutRegistry.setShortcutKeys(defaultKeys, keys);
}

/**
 * The keys the shortcut whose default keys are `defaultKeys` answers now.
 *
 * @param {string} defaultKeys
 */
export function readShortcutKeys(defaultKeys) {
  return shortcutRegistry.readShortcutKeys(defaultKeys);
}

/** @param {string} defaultKeys */
export function resetShortcutKeys(defaultKeys) {
  shortcutRegistry.resetShortcutKeys(defaultKeys);
}

/**
 * The description of another shortcut that already answers `keys`, or null.
 *
 * @param {string} defaultKeys
 * @param {string} keys
 */
export function findShortcutConflict(defaultKeys, keys) {
  return shortcutRegistry.findShortcutConflict(defaultKeys, keys);
}

/**
 * Register a shortcut. The canonical API accepts a definition with `keys` and `handler`; the
 * existing `(config, handler)` form remains supported. The returned disposer removes only this
 * registration, allowing a previous binding for the same keys to become active again. A definition
 * with no `keys` registers a command the palette lists but no key runs.
 *
 * @param {ShortcutConfig | CommandDefinition} config
 * @param {ShortcutHandler} [handler]
 * @returns {() => void}
 */
export function registerShortcut(config, handler) {
  return shortcutRegistry.register(config, handler);
}

/** @returns {ShortcutCommand[]} */
/** @param {{ element: Element | undefined } | null} [layer] The layer the palette opened over. */
export function getRegisteredShortcutCommands(layer = null) {
  return shortcutRegistry.getCommands(layer);
}

/** @param {() => void} listener */
export function subscribeToShortcuts(listener) {
  return shortcutRegistry.subscribe(listener);
}

/**
 * Temporarily replace an active shortcut while preserving and later restoring its owning handler.
 *
 * @param {ShortcutConfig} source_config
 * @param {ShortcutConfig} target_config
 * @param {ShortcutHandler} [fallback_handler]
 */
export function overrideShortcut(source_config, target_config, fallback_handler) {
  return shortcutRegistry.override(source_config, target_config, fallback_handler);
}

/**
 * @param {ShortcutConfig} source_config
 * @param {ShortcutConfig} target_config
 */
export function hasShortcutOverride(source_config, target_config) {
  return shortcutRegistry.hasOverride(source_config, target_config);
}

/**
 * Remove every registration with the same physical shortcut identity. Use the disposer returned by
 * `registerShortcut` when only one registration layer should be removed.
 *
 * @param {ShortcutConfig} config
 */
export function unregisterShortcut(config) {
  return shortcutRegistry.unregister(config);
}

/** @param {ShortcutConfig} config */
export function hasShortcut(config) {
  return shortcutRegistry.has(config);
}
