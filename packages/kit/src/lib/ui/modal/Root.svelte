<script lang="ts">
  import { tick, untrack } from "svelte";
  import type { Snippet } from "svelte";
  import { MediaQuery } from "svelte/reactivity";
  import { app, Card } from "../../index.js";
  import { acquireBodyScrollLock } from "../../utils/body-scroll-lock.js";
  import { merge } from "../../utils/css.js";
  import { holdDialogFocus } from "../../utils/dialog-focus.js";
  import { motionFade, motionFly, readMotionTiming } from "../../utils/motion.js";
  import { claimOverlayEscape, registerOverlay } from "../../utils/overlay-stack.js";
  import { registerPaletteHost } from "../command-palette/palette-host.svelte.js";
  import type { PaletteHost } from "../command-palette/palette-host.svelte.js";
  import { setShortcutLayer } from "../shortcuts/shortcut-layer.js";

  type Props = {
    isOpen: boolean;
    class?: string;
    children: Snippet;
    /** `window` fills the window but for a small gap all round, where the page shows behind. */
    width?: "small" | "medium" | "large" | "full" | "window";
    ariaLabel?: string;
    /** The dialog's short name, shown in the command palette when ⌘K turns the dialog into it. */
    paletteLabel?: string;
    /**
     * How its header, body and footer pad their sides, as a Card's: `even`, `tight` (6px),
     * `tight-left` or `tight-right`. Default is `"even"`
     */
    padding?: "even" | "tight" | "tight-left" | "tight-right";
    id?: string;
  };

  let {
    isOpen = $bindable(false),
    class: classes = "",
    children,
    width = "small",
    ariaLabel = "Modal",
    paletteLabel = undefined,
    padding = "even",
    id
  }: Props = $props();
  const generated_id = $props.id();
  const component_id = untrack(() => id ?? generated_id);
  const overlay_owner = Symbol("modal");
  // Its open state read as a value, so a bound getter re-read with the same answer (open while a
  // record is picked, a fresh record arriving) never re-runs what opening did: the effects below run
  // as it opens and closes, never on an update of what the getter reads. Writes still go to isOpen.
  const is_open = $derived(isOpen);

  const WIDTH_CLASSES = {
    small: "sm:max-w-lg",
    medium: "sm:max-w-2xl",
    large: "sm:max-w-4xl",
    full: "sm:max-w-6xl",
    // A column of the window's height, so a Carousel or a frame can fill what the header leaves.
    window:
      "m-3 flex h-[calc(100dvh-1.5rem)] w-[calc(100vw-1.5rem)] flex-col sm:m-6 sm:h-[calc(100dvh-3rem)] sm:w-[calc(100vw-3rem)] sm:max-w-none"
  };

  // The card's layout changes at Tailwind's sm screen, and its motion with it: under sm it is a sheet
  // at the window's foot, rising from below and dropping back; from sm up it sits centred at every
  // width, comes up a little from below on the smooth spring, and fades out in place.
  const centered_query = new MediaQuery("(min-width: 640px)", true);
  const SHEET_TRAVEL = 200;
  const DIALOG_RISE = 24;

  let is_sheet = $derived(!centered_query.current);
  let was_open = $state(false);
  let dialog_element: HTMLDivElement | undefined = $state();

  // Shortcuts and commands placed in the dialog are its own: they act, and are listed by ⌘K, while
  // it is the layer on top.
  setShortcutLayer(() => dialog_element);

  // ⌘K over the dialog turns it into the palette: the palette draws its panel here, in place of the
  // dialog's content, which stays mounted with what was typed in it.
  let palette_panel: Snippet | null = $state(null);
  let is_palette_shown = $derived(palette_panel !== null);
  const palette_host: PaletteHost = {
    getElement: () => dialog_element,
    label: () => paletteLabel ?? (ariaLabel === "Modal" ? "" : ariaLabel),
    caption: () => (paletteLabel && ariaLabel !== "Modal" ? ariaLabel : ""),
    show: (panel) => reshape(panel),
    hide: () => reshape(null)
  };

  $effect(() => {
    if (!is_open) return;

    return registerPaletteHost(palette_host);
  });

  let card_animation: Animation | null = null;

  function findCard() {
    return dialog_element?.querySelector<HTMLElement>("[data-tg-modal-card]") ?? null;
  }

  // Where the card's own layout puts it at a given size. It sits centred (or at the bottom, on a
  // phone), so its size alone moves it; the reshape translates it only by what that leaves.
  function measureCardAtSize(card: HTMLElement, size: { width: number; height: number }) {
    const { width, maxWidth, height } = card.style;

    card.style.width = `${size.width}px`;
    card.style.maxWidth = "none";
    card.style.height = `${size.height}px`;

    const rect = card.getBoundingClientRect();

    card.style.width = width;
    card.style.maxWidth = maxWidth;
    card.style.height = height;

    return rect;
  }

  function stopReshaping(card: HTMLElement) {
    card_animation?.cancel();
    card_animation = null;

    card.querySelectorAll<HTMLElement>(":scope > [data-tg-modal-face]").forEach((face) => {
      face.style.width = "";
    });
  }

  // The card's shape is read before the palette comes or goes, mid-move if it is still moving, and
  // again once every update has landed and any earlier move is stopped; it then moves from one to
  // the other on Kit's smooth spring: up to where the palette sits, to the palette's width and
  // corners, and back. The face it now shows keeps its final width throughout, so its text never
  // reflows mid-move. A dialog that is closing just swaps faces.
  async function reshape(panel: Snippet | null) {
    const card = is_open ? findCard() : null;
    const before = card
      ? { rect: card.getBoundingClientRect(), radius: getComputedStyle(card).borderRadius }
      : null;

    palette_panel = panel;
    await tick();

    if (!card || !before || !card.isConnected) return;

    stopReshaping(card);

    const after = card.getBoundingClientRect();
    const timing = readMotionTiming(card, { spring: "smooth" });

    if (!timing.duration) return;

    const start = measureCardAtSize(card, before.rect);

    const face = card.querySelector<HTMLElement>(":scope > [data-tg-modal-face]:not(.hidden)");

    if (face) face.style.width = `${after.width}px`;

    // The card's max width already is the new face's, so the move lifts it to start wider.
    const animation = card.animate(
      [
        {
          transform: `translate(${before.rect.left - start.left}px, ${before.rect.top - start.top}px)`,
          width: `${before.rect.width}px`,
          maxWidth: "none",
          height: `${before.rect.height}px`,
          borderRadius: before.radius
        },
        {
          transform: "translate(0px, 0px)",
          width: `${after.width}px`,
          maxWidth: "none",
          height: `${after.height}px`,
          borderRadius: getComputedStyle(card).borderRadius
        }
      ],
      { duration: timing.duration, easing: timing.css }
    );

    card_animation = animation;

    face?.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: readMotionTiming(card, { duration: "base" }).duration,
      delay: 60,
      fill: "backwards"
    });

    animation.finished
      .catch(() => {})
      .finally(() => {
        if (card_animation !== animation) return;

        card_animation = null;

        if (face) face.style.width = "";
      });
  }

  $effect.pre(() => {
    if (was_open && is_open && app.modalId !== component_id) {
      isOpen = false;
    }
  });

  $effect(() => {
    if (is_open) {
      app.modalId = component_id;
      was_open = true;
    } else {
      if (app.modalId === component_id) {
        app.modalId = "";
      }

      was_open = false;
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

      if (app.modalId === component_id) {
        app.modalId = "";
      }
    };
  });

  // Focus moves in as it opens, stays inside while it is on top, and goes back on close. Before
  // it draws, so the focus it opened from is read first.
  $effect.pre(() => {
    if (!is_open) return;

    return untrack(() => holdDialogFocus(() => dialog_element));
  });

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

<svelte:window onkeydowncapture={keydownCapture} onkeydown={keydown} />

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
      transition:motionFade={{ duration: "gentle" }}
    ></div>

    <div class="fixed inset-0 z-10 w-screen overflow-y-auto">
      <!-- While it is the palette, the card sits where Kit's palette does: high up, palette-wide. -->
      <div
        class={[
          "flex min-h-full items-end justify-center p-0 text-center",
          is_palette_shown ? "sm:items-start sm:pt-[15vh]" : "sm:items-center"
        ]}
        in:motionFly={is_sheet
          ? { duration: "gentle", y: SHEET_TRAVEL }
          : { duration: "gentle", spring: "smooth", y: DIALOG_RISE }}
        out:motionFly={is_sheet
          ? { duration: "gentle", y: SHEET_TRAVEL }
          : { duration: "quick", y: 0 }}
      >
        <Card
          data-tg-modal-card
          {padding}
          class={merge(
            `relative overflow-hidden bg-background-100 text-left shadow-xl ring-1 ring-gray-400 sm:w-full`,
            is_palette_shown
              ? "rounded-xl sm:max-w-lg"
              : `rounded-lg sm:my-8 ${WIDTH_CLASSES[width]}`,
            classes
          )}
        >
          <div class={is_palette_shown ? "hidden" : "contents"} data-tg-modal-face>
            {@render children?.()}
          </div>
          {#if palette_panel}
            <div data-tg-modal-face>
              {@render palette_panel()}
            </div>
          {/if}
        </Card>
      </div>
    </div>
  </div>
{/if}
