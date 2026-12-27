<script lang="ts">
  import { onMount, tick, untrack } from "svelte";
  import { app, hideCommandPalette, shortcutRegistry } from "../../index.js";
  import { motionFade, motionFly } from "../../utils/motion.js";
  import { registerOverlay } from "../../utils/overlay-stack.js";
  import { addShortcutTarget } from "../shortcuts/shortcut-targets.js";
  import { findKeyboardLayer } from "../shortcuts/shortcuts.svelte.js";
  import CommandPalettePanel from "./CommandPalettePanel.svelte";
  import { findPaletteHost, watchPaletteHost } from "./palette-host.svelte.js";
  import type { Command, ListedCommand } from "./types.d.ts";

  type Props = {
    commands?: Command[];
    /** Adds a last row that hands what was typed to an assistant; ⌘↵ runs it from anywhere. */
    onask?: (query: string) => void;
    /** The ask row's words before the quoted search. */
    askLabel?: string;
    /**
     * Answers each query with rows of the host's own, best first, or a promise of them, such as
     * issues it searches itself: they follow the palette's own matches, in the host's order. An
     * answer to an older query is dropped, and until the new one comes the last answer stays,
     * narrowed to the words typed, so a key never waits for it.
     */
    onsearch?: (query: string) => Command[] | Promise<Command[]>;
    /**
     * The footer's key hints (↑↓ Move, ↵ Open, Esc Close), each a control that does what its key
     * does. Off, the palette ends at its list; the keys work all the same. Default is `true`
     */
    showHints?: boolean;
    /**
     * More groups of words the search treats as the same, beside Kit's own (settings and
     * preferences, delete and remove, and others): typing one finds a command named by another.
     * Single words; their plurals count too, as every word's do.
     */
    synonyms?: string[][];
  };

  let {
    commands = [],
    onask,
    askLabel = "Ask the assistant",
    onsearch,
    showHints = true,
    synonyms = []
  }: Props = $props();

  type Opening = {
    over: ReturnType<typeof findKeyboardLayer>;
    host: ReturnType<typeof findPaletteHost>;
  };

  // The layer the palette opened over, read once as it opens, before the palette counts as one
  // itself; and the dialog that layer is, when the palette takes its place instead of opening on
  // top. Both hold until the closing palette has gone, so a layer changing under it never moves it,
  // and a dialog turning back measures the palette it last showed. Each opening is a new one, which
  // is what mounts the panel anew, even while the last one still fades out.
  let last_opening: Opening = { over: null, host: undefined };
  const opening = $derived.by(() => {
    if (app.showCommandPalette) {
      last_opening = untrack(() => {
        const over = findKeyboardLayer();

        return { over, host: findPaletteHost(over?.element) };
      });
    }

    return last_opening;
  });

  // Emptied in place, since `opening` goes on holding it until the palette next opens: kept, the
  // layer's element would hold the page it was on.
  function letGoOf(closed: Opening) {
    closed.over = null;
    closed.host = undefined;
  }

  let focus_before_palette: HTMLElement | null = null;
  let is_running_command = false;
  // Kept from one opening to the next, so the rows drawn under a resting pointer take no highlight
  // from someone who works the palette by its keys.
  let is_using_keyboard = $state(false);
  const overlay_owner = Symbol("command-palette");

  let palette_element: HTMLDivElement | undefined = $state();
  let panel_element: HTMLDivElement | undefined = $state();
  let panel_keys: { pressKey: (event: KeyboardEvent) => void } | undefined = $state();

  // Over a Kit dialog the palette draws its panel in the dialog's place, and closes when the dialog
  // does; elsewhere, its own overlay. Either way it is the topmost layer while open, so Escape closes
  // it first. Closing hands focus back to where it was; a command it runs gets focus back first, so
  // it can move focus itself.
  $effect(() => {
    if (!app.showCommandPalette) return;

    const palette_host = opening.host;

    focus_before_palette =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    // The dialog's own state, read as it turns into the palette, is not this effect's to follow.
    if (palette_host) untrack(() => palette_host.show(panel));

    const stop_watching_host = palette_host
      ? watchPaletteHost(palette_host, hideCommandPalette)
      : null;

    const release_overlay = registerOverlay(overlay_owner, {
      getElement: () => (palette_host ? panel_element : palette_element)
    });

    return () => {
      stop_watching_host?.();
      release_overlay();

      if (palette_host) palette_host.hide();
      if (is_running_command) return;

      const target = takeFocusBefore();

      tick().then(() => restoreFocusIfLost(target));
    };
  });

  // Read once, on whichever way out: held after, it would hold the page it was on.
  function takeFocusBefore() {
    const target = focus_before_palette;

    focus_before_palette = null;

    return target;
  }

  // Focus left in the closing palette is lost too: its search is inert while it fades out but keeps
  // focus until it goes, and then focus drops to the page.
  function restoreFocusIfLost(target: HTMLElement | null) {
    const active = document.activeElement;
    const is_focus_lost =
      !active ||
      active === document.body ||
      Boolean(active.closest("[inert]")) ||
      Boolean(palette_element?.contains(active)) ||
      Boolean(panel_element?.contains(active));

    if (is_focus_lost && target?.isConnected) target.focus({ preventScroll: true });
  }

  // Keys the palette used to save per command move to the shortcuts they changed, as the commands
  // that name them arrive.
  $effect(() => {
    const listed = commands.map((cmd) => ({ id: cmd.id, defaultConfig: cmd.defaultConfig }));

    untrack(() => shortcutRegistry.adoptPaletteBindings(listed));
  });

  // Told from here, never from the panel: that is mounted only while the palette is open, so nothing
  // would know the page has one to open.
  onMount(() => addShortcutTarget("command_palette"));

  // The palette closes first and the command runs once the page, or the dialog it stood in for,
  // is drawn again, so a command that focuses something there can.
  async function runCommand(cmd: ListedCommand) {
    const target = takeFocusBefore();

    is_running_command = true;
    hideCommandPalette();

    try {
      await tick();
      restoreFocusIfLost(target);
    } finally {
      is_running_command = false;
    }

    cmd.action?.();
  }
</script>

<svelte:window onkeydowncapture={(event) => panel_keys?.pressKey(event)} />

{#snippet panel()}
  {#key opening}
    {const shown = untrack(() => opening)}
    <CommandPalettePanel
      bind:this={panel_keys}
      bind:element={panel_element}
      bind:isUsingKeyboard={is_using_keyboard}
      {commands}
      {onask}
      {askLabel}
      {onsearch}
      {showHints}
      {synonyms}
      openedOver={shown.over}
      host={shown.host}
      overlayOwner={overlay_owner}
      onrun={runCommand}
      ongone={() => letGoOf(shown)}
    />
  {/key}
{/snippet}

{#if app.showCommandPalette && !opening.host}
  <!-- Above every popover (z-50) and tooltip (z-[51]) open on the page, as a menu or an opened paste
       it was opened from, so it paints over them and Esc closes it first. -->
  <div
    bind:this={palette_element}
    class="fixed inset-0 z-[52]"
    aria-label="Command palette"
    role="dialog"
    aria-modal="true"
    data-tg-layer
  >
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class="fixed inset-0 bg-black/60"
      transition:motionFade={{ duration: "quick" }}
      onclick={hideCommandPalette}
      onkeydown={() => {}}
    ></div>

    <div class="fixed inset-0 z-10 overflow-y-auto p-4 pt-[15vh]">
      <div
        class="mx-auto max-w-xl"
        in:motionFly={{ riseFrom: "above" }}
        out:motionFade={{ duration: "quick" }}
      >
        <div class="overflow-hidden rounded-xl bg-background-100 shadow-2xl ring-1 ring-gray-400">
          {@render panel()}
        </div>
      </div>
    </div>
  </div>
{/if}
