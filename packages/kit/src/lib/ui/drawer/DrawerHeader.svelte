<script lang="ts">
  import type { Snippet } from "svelte";
  import { on } from "svelte/events";
  import { prefersReducedMotion } from "svelte/motion";
  import { app, Button, CardHeader } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { readMotionTiming } from "../../utils/motion.js";
  import { isPullClosing } from "./pull-to-close.js";

  type Props = {
    title?: string;
    caption?: string;
    children?: Snippet;
    class?: string;
    swipeToDismiss?: boolean;
    onclose?: () => void;
  };

  let {
    title = undefined,
    caption = undefined,
    class: classes = "",
    children,
    swipeToDismiss = true,
    onclose
  }: Props = $props();

  // On a phone the drawer is a sheet from the bottom, and its header pulls it down: the sheet
  // follows, and let go past a quarter of its height, or flicked down, it closes, going on down from
  // where it was let go; short of that it springs back. A press on a control in the header (✕) stays
  // that control's.
  let is_swipeable = $derived(swipeToDismiss && app.width === "sm");

  function close() {
    onclose?.();
    app.drawerId = "";
  }

  function pullToClose(header: HTMLElement) {
    if (!is_swipeable) return;

    const found_sheet = header.closest<HTMLElement>("[data-tg-drawer-sheet]");

    if (!found_sheet) return;

    const sheet: HTMLElement = found_sheet;

    // Where it was pressed, and its last two moves, which give its speed as it lets go.
    let pull: {
      id: number;
      y: number;
      prev_y: number;
      prev_at: number;
      last_y: number;
      last_at: number;
      distance: number;
    } | null = null;

    function readDistance(event: PointerEvent) {
      return Math.max(0, event.clientY - (pull?.y ?? event.clientY));
    }

    const stops = [
      on(header, "pointerdown", (event) => {
        if (!event.isPrimary || event.button !== 0) return;
        if (event.target instanceof Element && event.target.closest("button, a, input, textarea")) {
          return;
        }

        pull = {
          id: event.pointerId,
          y: event.clientY,
          prev_y: event.clientY,
          prev_at: event.timeStamp,
          last_y: event.clientY,
          last_at: event.timeStamp,
          distance: 0
        };

        header.setPointerCapture(event.pointerId);
        sheet.getAnimations().forEach((animation) => animation.cancel());
      }),
      on(header, "pointermove", (event) => {
        if (!pull || event.pointerId !== pull.id) return;

        pull.prev_y = pull.last_y;
        pull.prev_at = pull.last_at;
        pull.last_y = event.clientY;
        pull.last_at = event.timeStamp;
        pull.distance = readDistance(event);
        sheet.style.transform = `translateY(${pull.distance}px)`;
      }),
      on(header, "pointerup", (event) => {
        if (!pull || event.pointerId !== pull.id) return;

        const distance = readDistance(event);
        const is_closing = isPullClosing({
          distance,
          sheet_height: sheet.offsetHeight,
          speed: (pull.last_y - pull.prev_y) / Math.max(1, pull.last_at - pull.prev_at),
          rest_ms: event.timeStamp - pull.last_at
        });

        pull = null;

        // Closing, the sheet keeps its offset while the drawer slides out under it.
        if (is_closing) return close();

        springBack(distance);
      }),
      on(header, "pointercancel", () => {
        if (!pull) return;

        const distance = pull.distance;

        pull = null;
        springBack(distance);
      })
    ];

    function springBack(distance: number) {
      sheet.style.transform = "";

      if (distance === 0 || prefersReducedMotion.current) return;

      const timing = readMotionTiming(sheet, { spring: "snappy" });

      sheet.animate([{ transform: `translateY(${distance}px)` }, { transform: "translateY(0)" }], {
        duration: timing.duration,
        easing: timing.css
      });
    }

    return () => {
      for (const stop of stops) stop();
    };
  }
</script>

<CardHeader
  class={merge(
    "sticky top-0 z-10 flex w-full",
    // The pull is the header's own, never the page's scroll.
    is_swipeable ? "relative touch-none" : "",
    classes
  )}
  {@attach pullToClose}
>
  {#if title || caption}
    <div class="flex w-full flex-row items-center justify-between">
      <div class="flex w-full flex-col">
        {#if title}
          <h4>{title}</h4>
        {/if}

        {#if caption}
          <p>{caption}</p>
        {/if}
      </div>

      <Button icon="close" ariaLabel="Close drawer" onclick={close} />
    </div>
  {:else}
    {@render children?.()}
  {/if}

  {#if is_swipeable}
    <!-- The sheet's grabber: the header pulls it down. -->
    <div
      class="pointer-events-none absolute inset-x-0 top-0 flex justify-center"
      aria-hidden="true"
      data-tg-drawer-grabber
    >
      <div class="mt-1.5 h-1 w-9 rounded-full bg-gray-400"></div>
    </div>
  {/if}
</CardHeader>
