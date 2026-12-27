<script lang="ts">
  import { untrack } from "svelte";
  import type { Snippet } from "svelte";
  import { app, Card } from "../../index.js";
  import { acquireBodyScrollLock } from "../../utils/body-scroll-lock.js";
  import { merge } from "../../utils/css.js";
  import { holdDialogFocus } from "../../utils/dialog-focus.js";
  import { motionFade, motionFly } from "../../utils/motion.js";
  import {
    claimOverlayEscape,
    claimOverlayPointerDismiss,
    registerOverlay
  } from "../../utils/overlay-stack.js";
  import { registerPaletteHost } from "../command-palette/palette-host.svelte.js";
  import type { PaletteHost } from "../command-palette/palette-host.svelte.js";
  import { setShortcutLayer } from "../shortcuts/shortcut-layer.js";

  type Props = {
    isOpen: boolean;
    class?: string;
    children: Snippet;
    closeOnBackdrop?: boolean;
    width?: "small" | "medium" | "large" | "full";
    onshow?: () => void;
    onhide?: () => void;
    ariaLabel?: string;
    /** The drawer's short name, shown in the command palette when ⌘K turns the drawer into it. */
    paletteLabel?: string;
    /**
     * How its header, body and footer pad their sides, as a Card's: `even`, `tight` (6px),
     * `tight-left` or `tight-right`. Default is `"even"`
     */
    padding?: "even" | "tight" | "tight-left" | "tight-right";
    /**
     * From sm up it floats 0.625rem in from the window's top, right and bottom, every corner
     * rounded, as an app's page card sits in its window; false keeps it flush against them. Under sm
     * every drawer is a sheet from the bottom. Default is `true`
     */
    floating?: boolean;
    id?: string;
  };

  let {
    isOpen = $bindable(false),
    class: classes = "",
    children,
    width = "small",
    closeOnBackdrop = false,
    onshow = () => {},
    onhide = () => {},
    ariaLabel = "Drawer",
    paletteLabel = undefined,
    padding = "even",
    floating = true,
    id
  }: Props = $props();
  const generated_id = $props.id();
  const component_id = untrack(() => id ?? generated_id);
  const overlay_owner = Symbol("drawer");
  // Its open state read as a value, so a bound getter re-read with the same answer (open while a
  // record is picked, a fresh record arriving) never re-runs what opening did: the effects below run
  // as it opens and closes, never on an update of what the getter reads. Writes still go to isOpen.
  const is_open = $derived(isOpen);
  // Under sm it is a sheet from the bottom, edge to edge; from sm up a panel at the right. Both are
  // the same elements, so crossing sm while it is open only moves it: what it holds stays mounted,
  // with a typed value, its focus and a card field's iframe.
  const is_sheet = $derived(app.width === "sm");
  const is_floating = $derived(floating && !is_sheet);

  let window_height = $state(500);
  let was_open = $state(false);
  let dialog_element: HTMLDivElement | undefined = $state();

  // Shortcuts and commands placed in the drawer are its own: they act, and are listed by ⌘K, while
  // it is the layer on top.
  setShortcutLayer(() => dialog_element);

  // ⌘K over the drawer turns it into the palette in place: same side, same width, the palette's
  // search and commands where the drawer's content was, which stays mounted with what was typed.
  let palette_panel: Snippet | null = $state(null);
  const palette_host: PaletteHost = {
    getElement: () => dialog_element,
    label: () => paletteLabel ?? (ariaLabel === "Drawer" ? "" : ariaLabel),
    caption: () => (paletteLabel && ariaLabel !== "Drawer" ? ariaLabel : ""),
    show: (panel) => (palette_panel = panel),
    hide: () => (palette_panel = null),
    fill: true
  };

  $effect(() => {
    if (!is_open) return;

    return registerPaletteHost(palette_host);
  });
  let panel_element: HTMLDivElement | undefined = $state();
  let pointer_started_on_backdrop = false;

  $effect.pre(() => {
    if (was_open && is_open && app.drawerId !== component_id) {
      isOpen = false;
    }
  });

  $effect(() => {
    if (is_open) {
      app.drawerId = component_id;
      was_open = true;

      if (typeof onshow === "function") {
        untrack(onshow);
      }
    } else {
      if (app.drawerId === component_id) {
        app.drawerId = "";
      }

      was_open = false;

      if (typeof onhide === "function") {
        untrack(onhide);
      }
    }
  });

  $effect(() => {
    if (!is_open) return;

    const release_overlay = registerOverlay(overlay_owner, {
      getElement: () => dialog_element
    });

    const release_scroll_lock = acquireBodyScrollLock();

    return () => {
      release_overlay();
      release_scroll_lock();

      if (app.drawerId === component_id) {
        app.drawerId = "";
      }
    };
  });

  // Focus moves in as it opens, stays inside while it is on top, and goes back on close. Before
  // it draws, so the focus it opened from is read first.
  $effect.pre(() => {
    if (!is_open) return;

    return untrack(() => holdDialogFocus(() => dialog_element));
  });

  function pointerdown(event: PointerEvent) {
    pointer_started_on_backdrop = Boolean(
      is_open &&
      closeOnBackdrop &&
      event.button === 0 &&
      event.target instanceof Node &&
      dialog_element?.contains(event.target) &&
      !panel_element?.contains(event.target) &&
      claimOverlayPointerDismiss(event, overlay_owner)
    );
  }

  function mouseup(event: MouseEvent) {
    const started_on_backdrop = pointer_started_on_backdrop;

    pointer_started_on_backdrop = false;

    if (!is_open || !closeOnBackdrop || !started_on_backdrop) return;
    if (!(event.target instanceof Node) || !dialog_element?.contains(event.target)) return;
    if (panel_element?.contains(event.target)) return;
    if (!claimOverlayPointerDismiss(event, overlay_owner)) return;

    isOpen = false;
  }

  function keydown(event: KeyboardEvent) {
    if (event.key === "Escape" && is_open) {
      if (!claimOverlayEscape(event, overlay_owner)) return;

      isOpen = false;
    }
  }

  function keydownCapture(event: KeyboardEvent) {
    if (
      event.key !== "Escape" ||
      !is_open ||
      (event.target instanceof Node && dialog_element?.contains(event.target))
    ) {
      return;
    }

    if (!claimOverlayEscape(event, overlay_owner)) return;

    isOpen = false;
  }
</script>

<svelte:window
  onpointerdown={pointerdown}
  onmouseup={mouseup}
  onkeydowncapture={keydownCapture}
  onkeydown={keydown}
  bind:innerHeight={window_height}
/>

{#if is_open}
  <div
    bind:this={dialog_element}
    class="fixed inset-0 z-40 outline-hidden"
    aria-label={ariaLabel}
    role="dialog"
    aria-modal="true"
    tabindex="-1"
    data-tg-layer
  >
    <div
      class="fixed inset-0 bg-black opacity-70"
      transition:motionFade|global={{ duration: "gentle" }}
    ></div>

    <div class="fixed inset-0 overflow-hidden">
      <div class="absolute inset-0 overflow-hidden">
        <!-- Floating, it sits --tg-drawer-inset in from the window's top, right and bottom, the inset
             an app's page card has, and as wide as the window less that inset on either side. -->
        <div
          class={[
            "tg-js-container pointer-events-none fixed flex pl-0 md:pl-10",
            is_floating
              ? "top-[var(--tg-drawer-inset)] right-[var(--tg-drawer-inset)] bottom-[var(--tg-drawer-inset)] max-w-[calc(100%-2*var(--tg-drawer-inset))] [--tg-drawer-inset:0.625rem]"
              : "inset-y-0 right-0 max-w-full"
          ]}
        >
          <div
            bind:this={panel_element}
            class="pointer-events-auto relative w-screen"
            transition:motionFly|global={is_sheet
              ? { duration: "gentle", y: window_height }
              : { duration: "gentle", x: 300, y: 0 }}
            class:max-w-md={!is_sheet && width === "small"}
            class:max-w-lg={!is_sheet && width === "medium"}
            class:max-w-2xl={!is_sheet && width === "large"}
            class:max-w-full={!is_sheet && width === "full"}
          >
            <!-- What a pull on a sheet's header moves: inside the part that slides, so closing goes
                 on down from where the pull let go. -->
            <!-- Floating, every corner is rounded and the panel clips what it holds to them, edged as
                 the page card is. Relative, so a Card made absolute inside is clipped too. -->
            <div
              class={[
                "relative flex h-full flex-col bg-background-100 shadow-xl ring-1",
                is_floating
                  ? "overflow-hidden rounded-lg ring-gray-alpha-300"
                  : "rounded-tl-lg rounded-bl-lg ring-gray-400"
              ]}
              data-tg-drawer-sheet
            >
              <Card
                {padding}
                class={merge("relative flex h-full flex-1 flex-col overflow-hidden", classes)}
              >
                <div class={palette_panel ? "hidden" : "contents"}>
                  {@render children?.()}
                </div>
                {#if palette_panel}
                  <div class="flex min-h-0 flex-1 flex-col" in:motionFade={{ duration: "base" }}>
                    {@render palette_panel()}
                  </div>
                {/if}
              </Card>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
{/if}
