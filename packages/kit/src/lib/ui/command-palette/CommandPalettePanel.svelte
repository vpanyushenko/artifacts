<script lang="ts">
  import { Check } from "@lucide/svelte";
  import { onDestroy, onMount, tick, untrack } from "svelte";
  import {
    app,
    formatShortcut,
    getRegisteredShortcutCommands,
    hideCommandPalette,
    KeyboardShortcut,
    shortcutRegistry,
    splitLabelByMatch,
    subscribeToShortcuts
  } from "../../index.js";
  import { fuzzyMatchAndSortWithForms } from "../../utils/fuzzy.js";
  import { claimOverlayEscape } from "../../utils/overlay-stack.js";
  import { createSearchTermForms, SEARCH_SYNONYMS } from "../../utils/search-words.js";
  import { normalizeConfig } from "../shortcuts/shortcuts.svelte.js";
  import type { findKeyboardLayer, ShortcutConfig } from "../shortcuts/shortcuts.svelte.js";
  import type { PaletteHost } from "./palette-host.svelte.js";
  import type { Command, CommandChoice, ListedCommand } from "./types.d.ts";

  type Props = {
    commands: Command[];
    onask?: (query: string) => void;
    askLabel: string;
    onsearch?: (query: string) => Command[] | Promise<Command[]>;
    showHints: boolean;
    synonyms: string[][];
    /** The layer the palette opened over, and the dialog it stands in for when that layer is one. */
    openedOver: ReturnType<typeof findKeyboardLayer>;
    host?: PaletteHost;
    overlayOwner: symbol;
    element?: HTMLDivElement;
    /** Whether the keys moved last, so rows under a resting pointer take no highlight. */
    isUsingKeyboard?: boolean;
    /** Closes the palette, then runs the command. */
    onrun: (command: ListedCommand) => void;
    /** Called once it has gone from the page, its fade over. */
    ongone: () => void;
  };

  // What the palette holds while it's open: its search, its rows and a command's choices. Mounted anew
  // each time the palette opens, so it starts clean whichever way it was opened, and gone with its
  // rows, whose actions belong to the page, once the palette has closed.
  let {
    commands,
    onask,
    askLabel,
    onsearch,
    showHints,
    synonyms,
    openedOver,
    host,
    overlayOwner,
    element = $bindable(),
    isUsingKeyboard = $bindable(false),
    onrun,
    ongone
  }: Props = $props();

  // A word typed also finds its plural or singular and its synonyms, each listed below the word
  // itself, so memory finds Memories and settings finds Preferences.
  const read_term_forms = $derived(createSearchTermForms([...SEARCH_SYNONYMS, ...synonyms]));

  // Rows drawn at once: a long list draws this many more as it scrolls near its end or the
  // highlight moves past the last one drawn.
  const ROWS_DRAWN_STEP = 30;
  // The footer's hints keep their look, lighten under the pointer and press as Kit's buttons do, as
  // a question card's Dismiss.
  const FOOTER_HINT_CLASS =
    "hover:bg-hover hover:text-gray-1000 tg-pressable -mx-1 flex items-center gap-1.5 rounded-sm px-1 py-0.5 disabled:pointer-events-none";
  const TABBABLE_SELECTOR =
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  const palette_id = $props.id();

  let search = $state("");
  let selected_index = $state(0);
  // The command whose choices are listed in place of the commands, and what was typed before.
  let choosing_command: ListedCommand | null = $state(null);
  let search_before_choices = "";
  let searched_choices: CommandChoice[] = $state([]);
  let is_searching_choices = $state(false);
  let choices_request = 0;
  // The host's last answer and the query it answered.
  let searched: { query: string; rows: Command[] } = $state({ query: "", rows: [] });
  let search_request = 0;
  let drawn_count = $state(ROWS_DRAWN_STEP);
  let shortcut_registry_version = $state(0);
  let shortcut_registry_change_count = 0;

  let input_ref: HTMLInputElement | undefined = $state();
  let list_ref: HTMLDivElement | undefined = $state();

  // A command handed over names a shortcut by its default keys, which a person may have changed.
  function resolveKeys(config: ShortcutConfig) {
    try {
      return shortcutRegistry.resolveSavedKeys(config);
    } catch {
      return null;
    }
  }

  // A registered command already carries the keys it answers now.
  function readKeysIdentity(keys: string) {
    try {
      return normalizeConfig({ keys });
    } catch {
      return keys;
    }
  }

  // A command handed over belongs to the page, unless it is global or its element sits inside the
  // layer the palette opened over, as a registered command's does.
  function isHandedInReach(cmd: Command) {
    if (openedOver === null || cmd.isGlobal === true) return true;

    const element = cmd.getElement?.();

    return Boolean(element && openedOver.element?.contains(element));
  }

  const resolved_commands = $derived.by(() => {
    shortcut_registry_version;

    const registered = getRegisteredShortcutCommands(openedOver);
    const registered_keys = new Set(
      registered.flatMap((cmd) => (cmd.keys ? [readKeysIdentity(cmd.keys)] : []))
    );

    const registered_ids = new Set(
      registered.flatMap((cmd) => (!cmd.keys && cmd.id ? [cmd.id] : []))
    );

    // A command handed over with keys stands for the shortcut registered with them, and one without
    // keys for the command registered without keys under its id: that registration is listed once,
    // on this row, which is shown before you type as the registration would have been.
    const claimed_keys = new Set<string>();
    const claimed_ids = new Set<string>();
    const provided_commands: ListedCommand[] = commands.map((cmd) => {
      const isInReach = isHandedInReach(cmd);
      let resolved = null;

      if (cmd.keys) resolved = resolveKeys({ keys: cmd.keys });
      else if (cmd.defaultConfig) resolved = resolveKeys(cmd.defaultConfig);

      const keys_identity = resolved?.id ?? "";
      const is_standing_for_id =
        isInReach && !cmd.keys && Boolean(cmd.id) && registered_ids.has(cmd.id ?? "");

      const is_standing_for_registered =
        is_standing_for_id ||
        (isInReach && Boolean(keys_identity) && registered_keys.has(keys_identity));

      if (is_standing_for_id && cmd.id) claimed_ids.add(cmd.id);
      else if (is_standing_for_registered) claimed_keys.add(keys_identity);

      if (!resolved) return { ...cmd, isInReach, is_standing_for_registered };

      const resolved_keys = "keys" in resolved.config ? resolved.config.keys : undefined;

      return cmd.keys
        ? { ...cmd, isInReach, is_standing_for_registered, keys: resolved_keys ?? cmd.keys }
        : {
            ...cmd,
            isInReach,
            is_standing_for_registered,
            shortcut: formatShortcut(resolved.config)
          };
    });

    const registered_commands: ListedCommand[] = registered
      .filter((cmd) =>
        cmd.keys ? !claimed_keys.has(readKeysIdentity(cmd.keys)) : !claimed_ids.has(cmd.id ?? "")
      )
      .map((cmd) => ({ ...cmd, is_registered: true }));

    // Above a dialog, only what can act there: its own commands first, then the global ones.
    const in_reach = [...provided_commands, ...registered_commands].filter(
      (command) => command.isInReach !== false
    );

    if (!openedOver) return in_reach;

    return [
      ...in_reach.filter((command) => !command.isGlobal),
      ...in_reach.filter((command) => command.isGlobal)
    ];
  });

  // On the page, before you type: the suggested commands and what the page registered, or every
  // command when nothing is suggested. Above a dialog, everything in reach.
  const own_commands = $derived.by(() => {
    const query = search.trim();

    if (query) {
      return fuzzyMatchAndSortWithForms(
        query,
        resolved_commands.map((command) => ({
          command,
          label: [command.label, command.category, command.keywords].filter(Boolean).join(" ")
        })),
        read_term_forms
      ).map((match) => match.command);
    }

    const has_suggestions = resolved_commands.some((command) => command.isSuggested);

    if (openedOver || !has_suggestions) return resolved_commands;

    return resolved_commands.filter(
      (command) =>
        command.isSuggested || command.is_registered || command.is_standing_for_registered
    );
  });

  // The host's rows for what is typed: its answer, or until it comes, its last answer narrowed to
  // the words typed. Like the page's other commands, above a dialog only the ones in reach there.
  const searched_rows: ListedCommand[] = $derived.by(() => {
    if (!onsearch) return [];

    const query = search.trim();
    let rows = searched.rows;

    if (searched.query !== query) {
      const words = query.toLowerCase().split(/\s+/).filter(Boolean);

      rows = rows.filter((row) => {
        const text = [row.label, row.keywords].filter(Boolean).join(" ").toLowerCase();

        return words.every((word) => text.includes(word));
      });
    }

    return openedOver ? rows.filter(isHandedInReach) : rows;
  });

  const listed_commands = $derived([...own_commands, ...searched_rows]);

  $effect(() => {
    if (!onsearch || !app.showCommandPalette || choosing_command) return;

    const query = search.trim();
    const request = ++search_request;
    const answer = untrack(() => onsearch(query));

    if (!(answer instanceof Promise)) {
      searched = { query, rows: answer };
      return;
    }

    answer
      .then((rows) => {
        if (request === search_request) searched = { query, rows };
      })
      .catch(() => {
        if (request === search_request) searched = { query, rows: [] };
      });
  });

  // A command's choices: a list filtered by what is typed, or a search's answer to it as it is.
  const listed_choices: ListedCommand[] = $derived.by(() => {
    const source = choosing_command?.choices;

    if (!source) return [];

    const query = search.trim();
    let choices = typeof source === "function" ? searched_choices : source;

    if (query && typeof source !== "function") {
      choices = fuzzyMatchAndSortWithForms(
        query,
        choices.map((choice) => ({
          command: choice,
          label: [choice.label, choice.keywords].filter(Boolean).join(" ")
        })),
        read_term_forms
      ).map((match) => match.command);
    }

    return choices.map((choice) => ({
      label: choice.label,
      action: choice.action,
      keywords: choice.keywords,
      icon: choice.icon,
      iconUrl: choice.iconUrl,
      is_current: choice.isCurrent === true
    }));
  });

  // A search asked again with each query; an answer that comes after a newer question is dropped.
  $effect(() => {
    const source = choosing_command?.choices;

    if (typeof source !== "function") return;

    const query = search.trim();
    const request = ++choices_request;

    is_searching_choices = true;

    Promise.resolve(untrack(() => source(query)))
      .then((choices) => {
        if (request !== choices_request) return;

        searched_choices = choices;
        selected_index = query
          ? 0
          : Math.max(
              0,
              choices.findIndex((choice) => choice.isCurrent)
            );

        drawThrough(selected_index);
        scrollToSelected();
      })
      .catch(() => {
        if (request === choices_request) searched_choices = [];
      })
      .finally(() => {
        if (request === choices_request) is_searching_choices = false;
      });
  });

  // The page's assistant is out of reach above a dialog, like the page's other commands.
  const ask_command: ListedCommand | null = $derived.by(() => {
    const query = search.trim();

    if (!onask || !query || openedOver || choosing_command) return null;

    return {
      label: `${askLabel}: “${query}”`,
      action: () => onask(query),
      keys: "mod+enter",
      is_ask: true
    };
  });

  const grouped = $derived.by(() => {
    const groups = new Map<string, ListedCommand[]>();

    for (const command of listed_commands) {
      const category = command.category || "Actions";

      groups.set(category, [...(groups.get(category) ?? []), command]);
    }

    return [...groups.entries()];
  });

  const flat_commands: ListedCommand[] = $derived(
    choosing_command
      ? listed_choices
      : [
          ...grouped.flatMap(([, group_commands]) => group_commands),
          ...(ask_command ? [ask_command] : [])
        ]
  );

  // The groups as drawn: their rows up to the drawn count, in order.
  const drawn_groups = $derived.by(() => {
    let left = drawn_count;
    const drawn: [string, ListedCommand[]][] = [];

    for (const [category, group_commands] of grouped) {
      if (left <= 0) break;

      drawn.push([category, group_commands.slice(0, left)]);
      left -= group_commands.length;
    }

    return drawn;
  });

  // The highlight is always on a drawn row: moving it past the last one drawn draws more.
  function drawThrough(index: number) {
    // The ask row is drawn apart from the rows, always.
    if (flat_commands[index]?.is_ask) return;
    if (index >= drawn_count) drawn_count = index + ROWS_DRAWN_STEP;
  }

  function drawMoreNearEnd() {
    if (!list_ref || drawn_count >= flat_commands.length) return;

    const distance = list_ref.scrollHeight - list_ref.scrollTop - list_ref.clientHeight;

    if (distance < list_ref.clientHeight) drawn_count += ROWS_DRAWN_STEP;
  }

  const selected_option_id = $derived(
    flat_commands.length ? `${palette_id}-option-${selected_index}` : undefined
  );

  // The list can shrink without a new search (a command unregistered, the ask row withdrawn), so
  // the selection follows it rather than pointing past its end.
  $effect(() => {
    if (selected_index >= flat_commands.length) {
      selected_index = Math.max(flat_commands.length - 1, 0);
    }
  });

  // Tab and Shift-Tab go round inside the open palette, as a modal dialog keeps them; with the search
  // its one stop, they stay in it.
  function keepTabInPalette(event: KeyboardEvent) {
    const root = element;

    if (!root) return;

    event.preventDefault();

    // A control with a negative tabindex is no stop, such as the footer's hints, which a click uses.
    const stops = Array.from(root.querySelectorAll<HTMLElement>(TABBABLE_SELECTOR)).filter(
      (stop) => stop.tabIndex >= 0 && !stop.closest("[inert]") && stop.getClientRects().length > 0
    );

    if (stops.length === 0) return;

    const index =
      document.activeElement instanceof HTMLElement ? stops.indexOf(document.activeElement) : -1;

    const step = event.shiftKey ? -1 : 1;

    stops[index === -1 ? 0 : (index + step + stops.length) % stops.length].focus();
  }

  onMount(() => {
    tick().then(() => input_ref?.focus());
  });

  onDestroy(() => ongone());

  onMount(() => {
    // Bump write-only. `notify()` runs subscribers synchronously, so this listener can fire while
    // a consumer's `$effect` (one that calls `registerShortcut`) is the active reaction. Reading
    // `shortcut_registry_version` here (e.g. via `++`) would register that effect as a dependency
    // of the counter, and the write would then re-invalidate it: effect_update_depth_exceeded. A
    // monotonic write from a plain counter invalidates `resolved_commands` without that read edge.
    return subscribeToShortcuts(() => {
      shortcut_registry_version = ++shortcut_registry_change_count;
    });
  });

  function scrollToSelected() {
    tick().then(() => {
      const el = list_ref?.querySelector(`[data-cmd-index="${selected_index}"]`);

      if (el) el.scrollIntoView({ block: "nearest" });
    });
  }

  // New words start from the top of a new list.
  function setSearch(next: string) {
    search = next;
    selected_index = 0;
    drawn_count = ROWS_DRAWN_STEP;
  }

  // The command's choices take the commands' place, the one it has now highlighted.
  function openChoices(cmd: ListedCommand) {
    search_before_choices = search;
    choosing_command = cmd;
    searched_choices = [];
    search = "";
    selected_index = Array.isArray(cmd.choices)
      ? Math.max(
          0,
          cmd.choices.findIndex((choice) => choice.isCurrent)
        )
      : 0;

    drawn_count = ROWS_DRAWN_STEP;
    drawThrough(selected_index);
    input_ref?.focus();
    scrollToSelected();
  }

  // Back to the commands as they were, the one whose choices these were highlighted.
  function closeChoices() {
    const from = choosing_command;

    choices_request++;
    choosing_command = null;
    is_searching_choices = false;
    search = search_before_choices;
    selected_index = Math.max(
      0,
      flat_commands.findIndex(
        (command) => command.label === from?.label && command.category === from?.category
      )
    );

    drawn_count = ROWS_DRAWN_STEP;
    drawThrough(selected_index);
    input_ref?.focus();
    scrollToSelected();
  }

  function executeCommand(cmd: ListedCommand) {
    if (cmd.choices) openChoices(cmd);
    else onrun(cmd);
  }

  function readPlaceholder() {
    if (choosing_command) return choosing_command.choicesPlaceholder ?? "Search";

    return host ? "Search what you can do here" : "Search pages and actions";
  }

  function readEmptyChoices() {
    const query = search.trim();

    if (is_searching_choices) return "Searching…";
    if (query) return `Nothing matches “${query}”`;

    return "Nothing to choose";
  }

  // What the keys do, and the footer's hints with them, so a hint clicked does what its key does.
  function moveSelection(step: number) {
    if (flat_commands.length === 0) return;

    isUsingKeyboard = true;
    selected_index = (selected_index + step + flat_commands.length) % flat_commands.length;
    drawThrough(selected_index);
    scrollToSelected();
  }

  function openSelected(is_asking = false) {
    let cmd = flat_commands[selected_index];

    if (is_asking && ask_command) cmd = ask_command;
    if (cmd) executeCommand(cmd);
  }

  function closeOrGoBack() {
    if (choosing_command) closeChoices();
    else hideCommandPalette();
  }

  /** The palette's keys, from wherever focus is, handed over by the palette. */
  export function pressKey(event: KeyboardEvent) {
    if (!app.showCommandPalette) return;
    // While an input method composes, its keys are its own: Enter commits, Escape cancels.
    if (event.isComposing || event.keyCode === 229) return;

    if (event.key === "Escape") {
      if (!claimOverlayEscape(event, overlayOwner)) return;

      closeOrGoBack();
      return;
    }

    if (event.key === "Tab") {
      keepTabInPalette(event);
      return;
    }

    if (event.key === "Backspace" && choosing_command && search === "") {
      event.preventDefault();
      closeChoices();
      return;
    }

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      moveSelection(event.key === "ArrowDown" ? 1 : -1);
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      openSelected(event.metaKey || event.ctrlKey);
    }
  }
</script>

{#snippet row(cmd: ListedCommand)}
  {const index = $derived(flat_commands.indexOf(cmd))}
  {const is_selected = $derived(index === selected_index)}
  {const query = $derived(search.trim())}
  <div
    id={`${palette_id}-option-${index}`}
    role="option"
    aria-selected={is_selected}
    tabindex="-1"
    data-cmd-index={index}
    class="tg-touch-row flex cursor-pointer items-center justify-between gap-3 rounded-md px-2 py-2 text-sm text-gray-1000 {is_selected
      ? 'bg-gray-200'
      : ''}"
    onmouseenter={() => {
      if (!isUsingKeyboard) selected_index = index;
    }}
    onclick={() => executeCommand(cmd)}
    onkeydown={() => {}}
  >
    <span class="flex min-w-0 items-center gap-2.5">
      {#if cmd.iconUrl}
        <img
          src={cmd.iconUrl}
          alt=""
          class="h-5 w-5 shrink-0 rounded-sm object-cover"
          data-command-icon
        />
      {:else if cmd.icon}
        <span
          class="flex h-5 w-5 shrink-0 items-center justify-center text-gray-900"
          aria-hidden="true"
          data-command-icon
        >
          <cmd.icon class="h-4 w-4" />
        </span>
      {/if}
      <span class="truncate" data-command-label>
        {#if query && !cmd.is_ask}
          {#each splitLabelByMatch(cmd.label, query, read_term_forms) as part, part_index (part_index)}
            {#if part.isMatch}
              <mark class="bg-transparent font-semibold text-gray-1000">{part.text}</mark>
            {:else}
              <span class="text-gray-900">{part.text}</span>
            {/if}
          {/each}
        {:else}
          {cmd.label}
        {/if}
      </span>
    </span>
    {#if cmd.is_current}
      <span class="flex shrink-0 items-center text-gray-1000" data-command-current>
        <Check class="h-4 w-4" aria-hidden="true" />
        <span class="sr-only">Current</span>
      </span>
    {:else if cmd.keys}
      <KeyboardShortcut keys={cmd.keys} size="small" hideOnTouch={false} />
    {:else if cmd.shortcut}
      <kbd
        class="inline-flex items-center rounded-sm border border-gray-500 px-1.5 py-0.5 font-sans text-xs text-gray-600"
      >
        {cmd.shortcut}
      </kbd>
    {/if}
  </div>
{/snippet}

{const header_label = $derived(host?.label() ?? "")}
{const header_caption = $derived(host?.caption?.() ?? "")}
<div
  bind:this={element}
  class={host?.fill ? "flex min-h-0 flex-1 flex-col" : ""}
  data-command-palette-panel
>
  {#if header_label}
    <div class="border-b border-gray-400 px-4 pt-4 pb-3" data-command-palette-header>
      <!-- The title of the dialog or drawer it stands in for, set as that header's title is. -->
      <h4>{header_label}</h4>
      {#if header_caption}
        <p class="text-xs text-gray-700">{header_caption}</p>
      {/if}
    </div>
  {/if}
  <div class="flex items-center gap-3 border-b border-gray-400 px-4">
    <svg
      class="h-4 w-4 shrink-0 text-gray-700"
      fill="none"
      viewBox="0 0 24 24"
      stroke-width="2"
      stroke="currentColor"
      aria-hidden="true"
    >
      <path
        stroke-linecap="round"
        stroke-linejoin="round"
        d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"
      />
    </svg>
    {#if choosing_command}
      <span
        class="flex shrink-0 items-center rounded-md bg-gray-alpha-200 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-gray-1000"
        data-command-palette-scope
      >
        {choosing_command.label}
      </span>
    {/if}
    <input
      bind:this={input_ref}
      bind:value={() => search, setSearch}
      type="text"
      role="combobox"
      aria-expanded="true"
      aria-controls={`${palette_id}-options`}
      aria-activedescendant={selected_option_id}
      aria-autocomplete="list"
      aria-label={choosing_command ? `Search ${choosing_command.label}` : "Search commands"}
      class="tg-touch-text h-12 w-full border-0 bg-background-100 px-0 text-sm text-gray-1000 placeholder-gray-600 outline-hidden focus:ring-0"
      placeholder={readPlaceholder()}
    />
  </div>

  <div
    bind:this={list_ref}
    id={`${palette_id}-options`}
    role="listbox"
    aria-label={choosing_command?.label ?? "Commands"}
    tabindex="-1"
    class="{host?.fill ? 'min-h-0 flex-1' : 'max-h-96'} overflow-y-auto p-2"
    onmousemove={() => {
      isUsingKeyboard = false;
    }}
    onscroll={drawMoreNearEnd}
  >
    {#if choosing_command}
      {#each listed_choices.slice(0, drawn_count) as choice, choice_index (choice_index)}
        {@render row(choice)}
      {:else}
        <div class="px-4 py-8 text-center text-sm text-gray-700">
          {readEmptyChoices()}
        </div>
      {/each}
    {:else}
      {#each drawn_groups as [category, group_commands] (category)}
        <div role="group" aria-label={category}>
          <div
            class="px-2 pt-2 pb-1 text-xs font-medium text-gray-700"
            aria-hidden="true"
            data-command-group={category}
          >
            {category}
          </div>
          {#each group_commands as cmd (cmd)}
            {@render row(cmd)}
          {/each}
        </div>
      {/each}
      {#if ask_command}
        <div class={grouped.length ? "mt-1 border-t border-gray-300 pt-1" : ""}>
          {@render row(ask_command)}
        </div>
      {:else if flat_commands.length === 0}
        <div class="px-4 py-8 text-center text-sm text-gray-700">
          Nothing matches “{search.trim()}”
        </div>
      {/if}
    {/if}
  </div>

  <!-- Each hint is its key: a click does what the key does. They take no tab stop and leave
         focus in the search, since Enter there always opens the selected item. -->
  {#if showHints}
    <div
      class="flex items-center gap-4 border-t border-gray-400 px-4 py-2 text-xs text-gray-700"
      data-command-palette-footer
    >
      <span class="flex items-center gap-1.5">
        <button
          type="button"
          tabindex={-1}
          aria-label="Move up"
          class={FOOTER_HINT_CLASS}
          disabled={flat_commands.length === 0}
          onpointerdown={(event) => event.preventDefault()}
          onclick={() => moveSelection(-1)}
        >
          <KeyboardShortcut keys="arrowup" size="small" hideOnTouch={false} />
        </button>
        <button
          type="button"
          tabindex={-1}
          aria-label="Move down"
          class={FOOTER_HINT_CLASS}
          disabled={flat_commands.length === 0}
          onpointerdown={(event) => event.preventDefault()}
          onclick={() => moveSelection(1)}
        >
          <KeyboardShortcut keys="arrowdown" size="small" hideOnTouch={false} />
        </button>
        <span aria-hidden="true">Move</span>
      </span>
      <button
        type="button"
        tabindex={-1}
        class={FOOTER_HINT_CLASS}
        aria-label="Open"
        disabled={flat_commands.length === 0}
        onpointerdown={(event) => event.preventDefault()}
        onclick={() => openSelected()}
      >
        <KeyboardShortcut keys="enter" size="small" hideOnTouch={false} />
        Open
      </button>
      <button
        type="button"
        tabindex={-1}
        aria-label={choosing_command ? "Back" : "Close"}
        class={FOOTER_HINT_CLASS}
        onpointerdown={(event) => event.preventDefault()}
        onclick={closeOrGoBack}
      >
        <KeyboardShortcut keys="escape" size="small" hideOnTouch={false} />
        {choosing_command ? "Back" : "Close"}
      </button>
    </div>
  {/if}
</div>
