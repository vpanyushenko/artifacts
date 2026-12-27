<script lang="ts">
  import { browser } from "$app/env";
  import { onDestroy, untrack } from "svelte";
  import type { Snippet } from "svelte";
  import { merge } from "../../utils/css.js";
  import { followBox, readDrawnBox } from "../../utils/follow-box.js";
  import { motionFade, readMotionTiming } from "../../utils/motion.js";
  import { readRoomAround, watchWindowRoom } from "../../utils/window-room.js";
  import { getContext } from "./context.svelte.js";

  type Props = {
    align?: "left" | "center" | "right";
    children?: Snippet;
    class?: string;
    placement?: "top" | "bottom" | "left" | "right";
  };

  let { align = "center", children, class: classes = "", placement = undefined }: Props = $props();

  const LAND_WAIT_MS = 1500;

  const context = getContext();
  const initial_placement = untrack(() => placement);
  if (context) context.placement = initial_placement || context.placement || "top";

  // Counted while mounted, so the wrapper knows it has something to show: a Tooltip with no text
  // mounts none, and its hover never warms the page.
  if (context) context.popover_count += 1;

  onDestroy(() => {
    if (context) context.popover_count -= 1;
  });

  let popover_element = $state<HTMLDivElement>();
  let root_element: HTMLElement | undefined;
  let position = $state({ top: 0, left: 0 });
  let is_anchor_moving = $state(false);
  // Nothing is drawn in a wrapper with no box of its own, so there is nowhere to show it.
  let is_anchor_missing = $state(false);

  function updatePosition(rect: DOMRect) {
    const popover_rect = popover_element?.getBoundingClientRect();

    if (!popover_rect) return;

    const gap = 8; // equivalent to Tailwind's p-2
    const room = readRoomAround(rect);
    const viewport = { width: window.innerWidth, top: room.top, bottom: room.bottom };

    const left_of_anchor = rect.left - popover_rect.width - gap;
    const right_of_anchor = rect.right + gap;
    const has_room_left = left_of_anchor >= gap;
    const has_room_right = right_of_anchor + popover_rect.width <= viewport.width - gap;
    let resolved_placement = context?.placement ?? "top";

    // With no room on either side it goes below, and from there above when below has none.
    if (
      (resolved_placement === "left" || resolved_placement === "right") &&
      !has_room_left &&
      !has_room_right
    ) {
      resolved_placement = "bottom";
    }

    let init_position;

    switch (resolved_placement) {
      case "bottom":
        init_position = {
          top: rect.bottom + gap,
          left: rect.left + rect.width / 2 - popover_rect.width / 2
        };

        break;
      case "left":
        init_position = {
          top: rect.top + rect.height / 2 - popover_rect.height / 2,
          left: rect.left - popover_rect.width - gap
        };

        break;
      case "right":
        init_position = {
          top: rect.top + rect.height / 2 - popover_rect.height / 2,
          left: rect.right + gap
        };

        break;
      case "top":
      default:
        init_position = {
          top: rect.top - popover_rect.height - gap,
          left: rect.left + rect.width / 2 - popover_rect.width / 2
        };
    }

    // A side placement with no room on its side flips to the other, as top and bottom do, before any
    // clamping, so it never slides over its own control.
    if (resolved_placement === "right" && !has_room_right && has_room_left) {
      init_position.left = left_of_anchor;
    } else if (resolved_placement === "left" && !has_room_left && has_room_right) {
      init_position.left = right_of_anchor;
    }

    // Adjust horizontal position to keep within viewport
    let adjusted_left = init_position.left;

    if (adjusted_left < gap) {
      // Too far left
      adjusted_left = gap;
    } else if (adjusted_left + popover_rect.width > viewport.width - gap) {
      // Too far right
      adjusted_left = viewport.width - popover_rect.width - gap;
    }

    // Adjust vertical position to keep within viewport
    let adjusted_top = init_position.top;

    if (adjusted_top < viewport.top + gap) {
      // Too far up
      adjusted_top = viewport.top + gap;

      // If placement was 'top', flip to bottom
      if (resolved_placement === "top") {
        adjusted_top = rect.bottom + gap;
      }
    } else if (adjusted_top + popover_rect.height > viewport.bottom - gap) {
      // Too far down
      adjusted_top = viewport.bottom - popover_rect.height - gap;

      // If placement was 'bottom', flip to top
      if (resolved_placement === "bottom") {
        adjusted_top = rect.top - popover_rect.height - gap;
      }
    }

    position = {
      top: adjusted_top,
      left: adjusted_left
    };
  }

  // An animation that moves the anchor: one applying a transform to something around it, as a menu
  // scaling in from 96% does. It also places the fixed tooltip against that box instead of the
  // window. A finished one counts while it still holds its last frame: a Svelte transition first
  // plays a placeholder that holds the start (the menu at 96%) until the animation itself begins. A
  // color fading on a hovered row moves nothing, and an endless loop (a spinner) never lands.
  function isMovingAnchor(animation: Animation, anchor: HTMLElement) {
    const effect = animation.effect;

    if (!(effect instanceof KeyframeEffect)) return false;
    if (animation.playState === "idle" || animation.playState === "paused") return false;
    if (
      animation.playState === "finished" &&
      !["forwards", "both"].includes(effect.getTiming().fill ?? "")
    ) {
      return false;
    }

    if (effect.pseudoElement || !effect.target?.contains(anchor)) return false;
    if (effect.getComputedTiming().endTime === Infinity) return false;

    return effect
      .getKeyframes()
      .some((frame) => "transform" in frame || "translate" in frame || "scale" in frame);
  }

  function isAnchorMoving(anchor: HTMLElement) {
    return document.getAnimations().some((animation) => isMovingAnchor(animation, anchor));
  }

  // A shown tooltip looks at its anchor each frame. While something moves the anchor, it waits
  // hidden, then takes its place; one left holding a transform for good stops holding the tooltip
  // after LAND_WAIT_MS. From then on it follows the anchor wherever layout alone carries it.
  function followAnchor(anchor: HTMLElement) {
    const started_at = performance.now();

    is_anchor_moving = isAnchorMoving(anchor);

    const stop_following = followBox(() => {
      const is_landing = is_anchor_moving;

      if (is_landing && isAnchorMoving(anchor) && performance.now() - started_at < LAND_WAIT_MS) {
        return null;
      }

      const box = readAnchorRect(anchor);

      is_anchor_moving = false;

      // An anchor taken out of the page, or out of the layout, has nowhere to be followed to.
      const is_drawn = anchor.isConnected && (box.width > 0 || box.height > 0);

      return is_landing || is_drawn ? box : null;
    }, updatePosition);

    return () => {
      stop_following();
      is_anchor_moving = false;
    };
  }

  // A tooltip taken away while it shows, with its text (a reason no longer true) or its control,
  // goes with the block around it, and Svelte plays no fade for a block a parent takes away. Out of
  // the page by then, it is put back at the end of the page to fade out where it showed, as one the
  // pointer leaves does. One already fading, or waiting hidden, just goes.
  function fadeOutWhenTakenAway(node: HTMLElement) {
    return () => {
      if (node.isConnected || !node.hasAttribute("data-tg-tooltip")) return;
      if (node.style.visibility === "hidden") return;

      const timing = readMotionTiming(node, { duration: "base" });

      if (!(timing.duration > 0)) return;

      node.removeAttribute("data-tg-tooltip");
      node.setAttribute("aria-hidden", "true");
      document.body.append(node);
      node
        .animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: timing.duration,
          easing: timing.css || "ease-out",
          fill: "forwards"
        })
        .finished.then(
          () => node.remove(),
          () => node.remove()
        );
    };
  }

  // A wrapper with no box of its own (`display: contents`, as a Button's keys tooltip has) is placed
  // against what it draws first: never its tooltip, which is in it too, nor what is hidden, such as
  // the tooltip's own description.
  function readAnchorRect(anchor: HTMLElement) {
    const box = readDrawnBox(anchor, popover_element);

    is_anchor_missing = box === null;

    return box ?? anchor.getBoundingClientRect();
  }

  $effect(() => {
    if (!context?.root_id || !context.is_showing || !browser) return;

    const anchor = document.getElementById(context.root_id);

    root_element = anchor ?? undefined;

    if (!anchor) return;

    updatePosition(readAnchorRect(anchor));

    return untrack(() => followAnchor(anchor));
  });

  // Words that change while it shows make it wider or taller, so it takes its place again, before
  // the page draws the new size.
  $effect(() => {
    const popover = popover_element;

    if (!popover) return;

    const observer = new ResizeObserver(() => {
      if (root_element && !is_anchor_moving) updatePosition(readAnchorRect(root_element));
    });

    observer.observe(popover);

    return () => observer.disconnect();
  });

  // A shown tooltip follows its control through any scroll: the window's, or a menu or pane
  // scrolling inside itself, whose scroll never bubbles, so it's caught on the way down, as the
  // dropdown's popover catches it. So it does as an on-screen keyboard comes or goes.
  $effect(() => {
    if (!context?.is_showing || !browser) return;

    const follow = () => {
      if (root_element) updatePosition(readAnchorRect(root_element));
    };

    const stop_watching = watchWindowRoom(follow);

    document.addEventListener("scroll", follow, true);

    return () => {
      stop_watching();
      document.removeEventListener("scroll", follow, true);
    };
  });
</script>

<svelte:window
  onresize={() => {
    if (context?.is_showing && root_element) updatePosition(readAnchorRect(root_element));
  }}
  onpointerdown={(event) => {
    if (
      context?.is_showing &&
      root_element &&
      event.target instanceof Node &&
      !root_element.contains(event.target)
    ) {
      context.is_showing = false;
    }
  }}
/>

{#if context?.is_showing && browser}
  <!-- data-tg-tooltip names the TooltipWrapper it shows for, so a host can tell a tooltip is up and
       whose it is; it goes as the fade out starts, since the tooltip is gone from then on, and comes
       back as a fade in starts: a tooltip shown again mid-fade (the pointer on the next chip) is the
       same element, whose attribute Svelte would not set again. One line as long as it fits the
       window less the margin placement keeps, then wrapped inside it. -->
  <div
    bind:this={popover_element}
    {@attach fadeOutWhenTakenAway}
    data-tg-tooltip={context.root_id}
    transition:motionFade
    onoutrostart={(event) => event.currentTarget.removeAttribute("data-tg-tooltip")}
    onintrostart={(event) => event.currentTarget.setAttribute("data-tg-tooltip", context.root_id)}
    class={merge(
      "pointer-events-none fixed z-[51] w-max max-w-[calc(100vw-16px)] rounded-md bg-background-200 px-3.5 py-1.5 text-left text-sm [overflow-wrap:anywhere] text-gray-900 shadow-lg",
      classes
    )}
    style="top: {position.top}px; left: {position.left}px;"
    style:visibility={is_anchor_moving || is_anchor_missing ? "hidden" : undefined}
  >
    {@render children?.()}
  </div>
{/if}
