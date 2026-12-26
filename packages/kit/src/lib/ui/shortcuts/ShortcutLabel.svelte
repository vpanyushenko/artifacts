<script lang="ts">
  import KeyboardShortcut from "./KeyboardShortcut.svelte";
  import { createShortcutHint } from "./shortcut-hint.svelte.js";

  /**
   * Left-aligned label that reveals a right-aligned shortcut hint when the pointer rests on, or
   * keyboard focus reaches, its nearest `.group` ancestor: the first hint waits a moment, and while
   * the pointer moves between controls the next ones show at once (`createShortcutHint`). Off-hover
   * the hint is hidden. While it shows it fades in as an overlay and the label's trailing edge fades
   * under it via a gradient mask (no hard ellipsis), measured from the hint's width so a wide two-key
   * sequence is always cleared. The hint never adds width to the control or moves anything around it.
   * The consuming element (a Button, a sidebar link, etc.) MUST carry the `group` class.
   */
  type Props = {
    label?: string;
    keys?: string;
    size?: "small" | "medium";
    /**
     * How the control around the label is sized. "row": wider than its label, as a sidebar link;
     * the hint keeps a gap from the label, which fades under it only where a long label runs into
     * it. "label": as wide as its label, as a Button; the hint lies over the label's end, reaching
     * into the control's padding, and the label fades out under it.
     */
    fit?: "row" | "label";
    class?: string;
  };

  let { label = "", keys = "", size = "small", fit = "row", class: classes = "" }: Props = $props();

  // A row keeps this gap between the label and the hint when there is room for both.
  const HINT_GAP_PX = 8;
  // Over a label, the hint reaches this far into the control's padding.
  const HINT_PADDING_REACH_PX = 4;

  let shortcut_width = $state(0);
  let room_width = $state(0);
  // A row's label fades only where the hint covers it, once its room has given way; a label's
  // own width is always covered.
  let is_label_covered = $derived(
    fit === "label" || room_width < shortcut_width + HINT_GAP_PX - 0.5
  );
  // Distance from the label's right edge that must read as fully transparent, and the fade before
  // it. A row clears the hint's part over the label and a small gap; over a label, the text runs
  // up to 2px short of the keys. Black/transparent below are mask-alpha stops, not palette colors.
  const fade_style = $derived(
    fit === "label"
      ? `--tg-fade-zone:${shortcut_width - HINT_PADDING_REACH_PX + 2}px;--tg-fade-ramp:16px`
      : `--tg-fade-zone:${shortcut_width + 12 - room_width}px;--tg-fade-ramp:24px`
  );

  const hint = createShortcutHint();

  function attachToControl(element: HTMLElement) {
    const control = element.closest(".group");

    return control ? hint.attach(control) : undefined;
  }
</script>

<span
  class="relative flex min-w-0 flex-1 items-center {classes}"
  data-tg-hint-visible={hint.is_visible ? "" : undefined}
  data-tg-hint-covers-label={is_label_covered ? "" : undefined}
  {@attach attachToControl}
>
  <span class="tg-fade-label min-w-0 flex-auto truncate text-left" style={fade_style}>
    {label}
  </span>

  {#if keys && fit === "row"}
    <!-- The hint's room in a row, which gives way entirely before the label shrinks at all, so a
         row with no room for it keeps the label's fade. -->
    <span
      aria-hidden="true"
      data-tg-hint-room
      bind:clientWidth={room_width}
      class="block min-w-0"
      style:width="{shortcut_width + HINT_GAP_PX}px"
      style:flex="0 1000000 auto"
    ></span>
  {/if}

  {#if keys}
    <span
      bind:clientWidth={shortcut_width}
      class={[
        "pointer-events-none absolute top-1/2 -translate-y-1/2 transition-opacity",
        hint.is_visible ? "opacity-100" : "opacity-0"
      ]}
      style:right={fit === "label" ? `-${HINT_PADDING_REACH_PX}px` : "0"}
      data-tg-hint-keys
    >
      <KeyboardShortcut {keys} {size} />
    </span>
  {/if}
</span>

<style>
  [data-tg-hint-visible][data-tg-hint-covers-label] .tg-fade-label {
    -webkit-mask-image: linear-gradient(
      to right,
      black 0,
      black calc(100% - var(--tg-fade-zone, 1.5rem) - var(--tg-fade-ramp, 24px)),
      transparent calc(100% - var(--tg-fade-zone, 1.5rem))
    );
    mask-image: linear-gradient(
      to right,
      black 0,
      black calc(100% - var(--tg-fade-zone, 1.5rem) - var(--tg-fade-ramp, 24px)),
      transparent calc(100% - var(--tg-fade-zone, 1.5rem))
    );
  }
</style>
