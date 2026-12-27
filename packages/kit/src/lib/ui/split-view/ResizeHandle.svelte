<script lang="ts">
  import { onDestroy } from "svelte";
  import { merge } from "../../utils/css.js";

  type Props = {
    label: string;
    /** The id of what it resizes. */
    controls?: string;
    /** Which way the line runs: down between halves side by side, across between stacked ones. */
    orientation?: "vertical" | "horizontal";
    /** The size of what it resizes, and how small and big it can be, in percents. */
    value: number;
    min: number;
    max: number;
    ondragstart: () => void;
    /** How far the pointer is from where it took hold, across the line. */
    ondrag: (distance_px: number) => void;
    ondragend: () => void;
    /** A key asks for this size, in percents within min and max. */
    onstep: (percent: number) => void;
    onreset: () => void;
  };

  let {
    label,
    controls = undefined,
    orientation = "vertical",
    value,
    min,
    max,
    ondragstart,
    ondrag,
    ondragend,
    onstep,
    onreset
  }: Props = $props();

  const STEP_PERCENT = 2;
  const BIG_STEP_PERCENT = 10;

  let drag: { pointer: number; origin: number } | null = $state(null);

  let is_dragging = $derived(drag !== null);
  let shown_value = $derived(Math.round(value));
  let is_vertical = $derived(orientation === "vertical");

  // A window narrowed mid-drag takes the handle away before the press ends.
  onDestroy(() => {
    if (drag) ondragend();
  });

  function readPosition(event: PointerEvent) {
    return is_vertical ? event.clientX : event.clientY;
  }

  function startDrag(event: PointerEvent & { currentTarget: HTMLDivElement }) {
    if (!event.isPrimary || event.button !== 0) return;

    drag = { pointer: event.pointerId, origin: readPosition(event) };
    // Captured, so the moves keep coming here over a frame and outside the window.
    event.currentTarget.setPointerCapture(event.pointerId);
    ondragstart();
  }

  function moveDrag(event: PointerEvent) {
    if (drag?.pointer !== event.pointerId) return;
    // The press ended where the page never heard of it, such as over the browser's own menu.
    if (event.buttons === 0) return endDrag(event);

    ondrag(readPosition(event) - drag.origin);
  }

  function endDrag(event: PointerEvent) {
    if (drag?.pointer !== event.pointerId) return;

    drag = null;
    ondragend();
  }

  function handleKeydown(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;

    const step = event.shiftKey ? BIG_STEP_PERCENT : STEP_PERCENT;
    const next = {
      [is_vertical ? "ArrowLeft" : "ArrowUp"]: shown_value - step,
      [is_vertical ? "ArrowRight" : "ArrowDown"]: shown_value + step,
      Home: min,
      End: max
    }[event.key];

    if (next === undefined) return;

    event.preventDefault();
    onstep(Math.min(max, Math.max(min, next)));
  }
</script>

<!-- A separator that takes focus is a control: ARIA's window splitter. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  role="separator"
  tabindex="0"
  aria-label={label}
  aria-controls={controls}
  aria-orientation={orientation}
  aria-valuemin={Math.round(min)}
  aria-valuemax={Math.round(max)}
  aria-valuenow={shown_value}
  aria-valuetext={`${shown_value}%`}
  data-tg-resize-handle={is_dragging ? "dragging" : "idle"}
  class={merge(
    "group/handle relative z-10 shrink-0 touch-none bg-gray-400 text-gray-600 outline-hidden select-none focus-visible:bg-primary focus-visible:text-primary focus-visible:ring-focus focus-visible:ring-primary",
    is_vertical ? "w-px cursor-col-resize" : "h-px cursor-row-resize",
    is_dragging ? "text-primary" : ""
  )}
  onpointerdown={startDrag}
  onpointermove={moveDrag}
  onpointerup={endDrag}
  onpointercancel={endDrag}
  onlostpointercapture={endDrag}
  onkeydown={handleKeydown}
  ondblclick={onreset}
>
  <!-- What takes the press: 11px across the line, 44px where a finger is the main pointer. -->
  <span
    class={merge(
      "absolute",
      is_vertical
        ? "-inset-x-[5px] inset-y-0 pointer-coarse:inset-x-[calc((100%-var(--tg-touch-size))/2)]"
        : "inset-x-0 -inset-y-[5px] pointer-coarse:inset-y-[calc((100%-var(--tg-touch-size))/2)]"
    )}
  ></span>
  <!-- The lit line lies over the resting one, so lighting it moves nothing. A pointer only crossing
       the line is gone before the delay ends, so it doesn't flash. -->
  <span
    data-tg-resize-lit
    class={merge(
      "pointer-events-none absolute bg-primary opacity-0 transition-opacity duration-[var(--motion-duration-quick)] ease-[var(--motion-ease-out)] [@media(hover:hover)]:group-hover/handle:opacity-100 [@media(hover:hover)]:group-hover/handle:delay-[var(--motion-duration-quick)]",
      is_vertical ? "-inset-x-px inset-y-0" : "inset-x-0 -inset-y-px",
      is_dragging ? "opacity-100" : ""
    )}
  ></span>
  <!-- A finger has no hover to light the line, so a grip says it moves. -->
  <span
    data-tg-resize-grip
    class={merge(
      "pointer-events-none absolute top-1/2 left-1/2 hidden -translate-x-1/2 -translate-y-1/2 rounded-full bg-current pointer-coarse:block",
      is_vertical ? "h-9 w-1" : "h-1 w-9"
    )}
  ></span>
</div>
