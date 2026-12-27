<script lang="ts">
  import { flushSync } from "svelte";
  import {
    ACCENTS,
    LOOKS,
    SCALES,
    TabsActive,
    TabsButton,
    TabsWrapper,
    THEMES,
    TYPE_SETS
  } from "../../index.js";

  /**
   * Presentational appearance picker (Looks gallery + Custom slot + Customize). It owns the selection
   * UI and emits the chosen `{ palette, typeSet, accent, scale }` via bind:appearance + onchange; the
   * consumer decides what to do with it (apply live in the app, apply to a scoped preview on pages,
   * persist to the DB, etc.). It never re-themes the document itself. Scale is orthogonal to the
   * Look: it stays put when a Look or a custom axis changes, and has its own always-visible row.
   */
  type Props = {
    appearance?: { palette: string; typeSet: string; accent: string; scale: string };
    onchange?: (appearance: {
      palette: string;
      typeSet: string;
      accent: string;
      scale: string;
    }) => void;
    showScale?: boolean;
    showCustom?: boolean;
    label?: string;
  };

  let {
    appearance = $bindable({
      palette: "dim",
      typeSet: "system",
      accent: "orange",
      scale: "comfortable"
    }),
    onchange,
    showScale = true,
    showCustom = true,
    label = ""
  }: Props = $props();

  const palette_options = THEMES.map((theme) => ({ id: theme.id, label: theme.label }));
  const type_set_options = Object.entries(TYPE_SETS).map(([id, set]) => ({ id, label: set.label }));
  const accent_options = Object.entries(ACCENTS).map(([id, hsla]) => ({ id, hsla }));
  const scale_options = Object.entries(SCALES).map(([id, scale]) => ({ id, label: scale.label }));

  function matchLook(v: { palette: string; typeSet: string; accent: string }) {
    return (
      LOOKS.find(
        (look) =>
          look.palette === v.palette && look.typeSet === v.typeSet && look.accent === v.accent
      )?.id ?? "custom"
    );
  }

  // Writable derived selection follows externally supplied appearance values, while user-entered
  // Custom mode can temporarily override a tuple that also matches a named Look.
  let selected = $derived(matchLook(appearance));

  let all_tiles = $derived([
    ...LOOKS,
    ...(showCustom
      ? [
          {
            id: "custom",
            label: "Custom",
            palette: appearance.palette,
            typeSet: appearance.typeSet,
            accent: appearance.accent
          }
        ]
      : [])
  ]);

  function commit(
    next: { palette: string; typeSet: string; accent: string; scale: string },
    preserve_custom: boolean = false
  ) {
    flushSync(() => {
      appearance = next;
    });

    if (preserve_custom) selected = "custom";

    onchange?.(next);
  }

  function selectTile(entry: { id: string; palette: string; typeSet: string; accent: string }) {
    // Scale is orthogonal to a Look, so selecting a tile preserves the current scale.
    if (entry.id === "custom") {
      selected = "custom";
      return;
    }

    commit({
      palette: entry.palette,
      typeSet: entry.typeSet,
      accent: entry.accent,
      scale: appearance.scale
    });
  }

  function setAxis(axis: "palette" | "typeSet" | "accent", next: string) {
    const custom = {
      palette: appearance.palette,
      typeSet: appearance.typeSet,
      accent: appearance.accent,
      [axis]: next
    };

    commit({ ...custom, scale: appearance.scale }, true);
  }

  function setScale(next: string) {
    commit(
      {
        palette: appearance.palette,
        typeSet: appearance.typeSet,
        accent: appearance.accent,
        scale: next
      },
      selected === "custom"
    );
  }
</script>

<fieldset class="min-w-0">
  {#if label}<legend class="mb-2 block text-sm leading-6 font-medium text-gray-1000">{label}</legend
    >{/if}
  <div
    class="grid grid-cols-2 gap-3 {showCustom ? 'lg:grid-cols-5' : 'lg:grid-cols-4'}"
    role="group"
    aria-label={label || "Looks"}
  >
    {#each all_tiles as entry (entry.id)}
      {const set = $derived(TYPE_SETS[entry.typeSet] || TYPE_SETS.system)}
      <button
        type="button"
        aria-label={entry.label}
        aria-pressed={selected === entry.id}
        onclick={() => selectTile(entry)}
        class="rounded-xl border bg-background-100 p-3 text-left transition {selected === entry.id
          ? 'border-primary ring-2 ring-primary'
          : 'border-gray-300 hover:border-gray-500'}"
      >
        <div
          data-theme-preview={entry.palette}
          class="flex items-center justify-between rounded-lg bg-background-200 p-4 ring-1 ring-gray-alpha-400"
        >
          <span class="text-2xl text-gray-1000" style="font-family:{set.heading}">Ag</span>
          <span
            class="h-5 w-5 rounded-full ring-1 ring-gray-alpha-400"
            style="background:hsl({ACCENTS[entry.accent] || entry.accent})"
          ></span>
        </div>
        <div class="mt-3 text-sm font-semibold text-gray-1000">{entry.label}</div>
      </button>
    {/each}
  </div>

  {#if showScale}
    <div class="space-y-2 mt-5" role="group" aria-label="Scale">
      <span class="text-xs text-gray-900">Scale</span>
      <TabsWrapper
        activeId={`scale-${appearance.scale}`}
        size="medium"
        class="w-fit"
        ariaLabel="Scale"
      >
        {#each scale_options as option (option.id)}
          <TabsButton
            id={`scale-${option.id}`}
            useIdAsLabel={false}
            onclick={() => setScale(option.id)}
            class="flex-none px-4"
          >
            {option.label}
          </TabsButton>
        {/each}
        <TabsActive />
      </TabsWrapper>
    </div>
  {/if}

  {#if showCustom && selected === "custom"}
    <div class="space-y-5 mt-5 border-t border-gray-300 pt-5">
      <div class="space-y-2">
        <span class="text-xs text-gray-900">Palette</span>
        <TabsWrapper
          activeId={`palette-${appearance.palette}`}
          size="medium"
          class="w-fit"
          ariaLabel="Palette"
        >
          {#each palette_options as option (option.id)}
            <TabsButton
              id={`palette-${option.id}`}
              useIdAsLabel={false}
              onclick={() => setAxis("palette", option.id)}
              class="flex-none px-4"
            >
              {option.label}
            </TabsButton>
          {/each}
          <TabsActive />
        </TabsWrapper>
      </div>

      <div class="space-y-2">
        <span class="text-xs text-gray-900">Type</span>
        <TabsWrapper
          activeId={`typeset-${appearance.typeSet}`}
          size="medium"
          class="w-fit"
          ariaLabel="Type"
        >
          {#each type_set_options as option (option.id)}
            <TabsButton
              id={`typeset-${option.id}`}
              useIdAsLabel={false}
              onclick={() => setAxis("typeSet", option.id)}
              class="flex-none px-4"
            >
              <span style="font-family:{TYPE_SETS[option.id].heading}">{option.label}</span>
            </TabsButton>
          {/each}
          <TabsActive />
        </TabsWrapper>
      </div>

      <div class="space-y-2">
        <span class="text-xs text-gray-900">Accent</span>
        <div class="flex flex-wrap items-center gap-2" role="group" aria-label="Accent">
          {#each accent_options as option (option.id)}
            <button
              type="button"
              aria-label={option.id}
              aria-pressed={appearance.accent === option.id}
              onclick={() => setAxis("accent", option.id)}
              class="h-7 w-7 rounded-full ring-1 ring-gray-alpha-400 {appearance.accent ===
              option.id
                ? 'ring-2 ring-gray-1000'
                : ''}"
              style="background:hsl({option.hsla})"
            ></button>
          {/each}
        </div>
      </div>
    </div>
  {/if}
</fieldset>
