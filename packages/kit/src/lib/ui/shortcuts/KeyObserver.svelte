<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import {
    app,
    registerShortcut,
    toggleCommandPalette,
    toggleDarkMode,
    toggleSidebar
  } from "../../index.js";
  import { listenToPageCopy } from "../../utils/selection-copy.js";
  import { isFocusMovingKey } from "./focus-keys.js";
  import { hasShortcutTarget } from "./shortcut-targets.js";
  import { SHORTCUT_KEYS_STORAGE_KEY, shortcutRegistry } from "./shortcuts.svelte.js";
  import type { ShortcutConfig } from "./shortcuts.svelte.js";

  type Props = {
    enableDarkModeShortcut?: boolean;
    /**
     * When focus rings show. `focused`: once the keyboard moves focus, until a click, and on a text
     * field whenever it has focus. `navigating`: only while the keyboard moves focus; a click,
     * typing, Enter, Space, Escape or a shortcut puts them away, text fields included.
     */
    focusRings?: "focused" | "navigating";
  };

  let { enableDarkModeShortcut = true, focusRings = "focused" }: Props = $props();

  let shortcut_disposers: (() => void)[] = [];

  // Written on the page, so Kit's Tailwind plugin and base styles follow the same choice.
  $effect(() => {
    if (focusRings === "navigating") document.documentElement.dataset.focusRings = "navigating";
    else delete document.documentElement.dataset.focusRings;

    return () => {
      delete document.documentElement.dataset.focusRings;
    };
  });

  // Kit's keyboard-only focus (`keyboardFocusVariant`): focus rings show once a key that moves focus
  // has moved it, and never after a click or a shortcut. The window going to the back takes them
  // with it; coming forward with focus still where it was brings them back, and only then: Chrome
  // counts the control focus returns to with the window as keyboard focus, even a clicked one.
  let focused_when_away: Element | null = null;

  function markKeyboardFocus(event: KeyboardEvent) {
    if (isFocusMovingKey(event)) {
      document.documentElement.dataset.keyboard = "";
      return;
    }

    if (document.documentElement.dataset.focusRings !== "navigating") return;

    // Acting on what has focus rather than moving it puts the rings away.
    const is_action =
      event.key === "Enter" ||
      event.key === "Escape" ||
      event.key.length === 1 ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey;

    if (is_action) clearKeyboardFocus();
  }

  function clearKeyboardFocus() {
    delete document.documentElement.dataset.keyboard;
    focused_when_away = null;
  }

  function onWindowBlur() {
    const had_rings = "keyboard" in document.documentElement.dataset;

    clearKeyboardFocus();

    if (had_rings) focused_when_away = document.activeElement;
  }

  function onWindowFocus() {
    if (focused_when_away && document.activeElement === focused_when_away) {
      document.documentElement.dataset.keyboard = "";
    }

    focused_when_away = null;
  }

  const default_shortcuts: {
    id: string;
    defaultConfig: ShortcutConfig;
    handler: () => void;
  }[] = [
    {
      id: "command_palette",
      defaultConfig: {
        keys: "meta+k",
        isGlobal: true,
        allowInInput: true,
        repeatable: true,
        enabled: () => hasShortcutTarget("command_palette")
      },
      handler: toggleCommandPalette
    },
    {
      id: "toggle_sidebar",
      defaultConfig: {
        keys: "meta+b",
        allowInInput: true,
        repeatable: true,
        enabled: () => hasShortcutTarget("sidebar")
      },
      handler: toggleSidebar
    },
    {
      id: "toggle_dark_mode",
      defaultConfig: { key: "d", meta: true, shift: true },
      handler: toggleDarkMode
    }
  ];

  function registerAll() {
    for (const shortcut of default_shortcuts) {
      if (shortcut.id === "toggle_dark_mode" && !enableDarkModeShortcut) continue;

      shortcut_disposers.push(registerShortcut(shortcut.defaultConfig, shortcut.handler));
    }
  }

  function unregisterAll() {
    for (const dispose of shortcut_disposers) {
      dispose();
    }

    shortcut_disposers = [];
  }

  function onkeydown(event: KeyboardEvent & { handled?: boolean }) {
    if (event.handled) return;
    if (shortcutRegistry.handleKeyDown(event)) event.handled = true;
  }

  function onkeyup(event: KeyboardEvent & { handled?: boolean }) {
    if (event.handled) return;
    if (shortcutRegistry.handleKeyUp(event)) event.handled = true;
  }

  onMount(() => {
    app.darkMode = document.documentElement.classList.contains("dark");
    app.theme =
      document.documentElement.getAttribute("data-theme") || (app.darkMode ? "dark" : "light");

    registerAll();

    // Capturing, so a component that stops a key or a press from bubbling still moves the flag.
    window.addEventListener("keydown", markKeyboardFocus, true);
    window.addEventListener("pointerdown", clearKeyboardFocus, true);
    window.addEventListener("blur", onWindowBlur);
    window.addEventListener("focus", onWindowFocus);

    // Every app mounts this once, so its copies give a list's numbers and dashes, in prose that
    // registers no reader of its own too (a docs page, a guide).
    const stop_copy = listenToPageCopy(document);

    return () => {
      window.removeEventListener("keydown", markKeyboardFocus, true);
      window.removeEventListener("pointerdown", clearKeyboardFocus, true);
      window.removeEventListener("blur", onWindowBlur);
      window.removeEventListener("focus", onWindowFocus);
      stop_copy();
    };
  });

  onDestroy(() => {
    unregisterAll();
  });
</script>

<!-- Keys changed in another tab apply here too. -->
<svelte:window
  {onkeydown}
  {onkeyup}
  onstorage={(event) => {
    if (event.key === SHORTCUT_KEYS_STORAGE_KEY) shortcutRegistry.reloadSavedShortcutKeys();
  }}
/>
