<script lang="ts">
  import { navigating } from "$app/state";
  import { onDestroy, onMount, tick, untrack } from "svelte";
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { on } from "svelte/events";
  import { app, Divider, hideDropdown } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { followBox } from "../../utils/follow-box.js";
  import { motionFade, motionScale } from "../../utils/motion.js";
  import {
    claimOverlayEscape,
    claimOverlayPointerDismiss,
    registerOverlay
  } from "../../utils/overlay-stack.js";
  import { readPaddingSides } from "../../utils/padding.js";
  import { readRoomAround, watchWindowRoom } from "../../utils/window-room.js";
  import { IS_MAC } from "../shortcuts/shortcuts.svelte.js";
  import { followAnchor, followBoundary, readAnchor, readBoundary } from "./anchor.js";
  import type { PopoverAnchor, PopoverBoundary } from "./anchor.js";
  import { getContext, initPopoverContext } from "./context.svelte.js";
  import type { DropdownContext, PopoverCloseReason } from "./context.svelte.js";
  import {
    findDropdownTrigger,
    isPressOnControl,
    readFocusPlace,
    returnDropdownFocus
  } from "./focus-return.js";
  import type { FocusPlace } from "./focus-return.js";
  import { isPressLetOff } from "./let-off.js";
  import { followTyping } from "./typing.js";

  type Props = {
    /**
     * What it hangs from in place of its DropdownWrapper, and follows while it is open: an element, a
     * Range (selected words), or a function giving a box or a point. It then opens and closes by
     * `isOpen` alone, whatever wrapper is around it, and closes once what it hangs from is out of the
     * page, or scrolled out of view unless `closeOutOfView` is false. Null hangs it from nothing, so it
     * closes. Default: its DropdownWrapper
     */
    anchor?: PopoverAnchor | null;
    /**
     * What it stays within, and follows while it is open: an element, or a function giving a box in
     * the window's pixels. It takes its sides, width and height from the room in that box rather than
     * in the window, 8px from its edges. With no box, or one of no size, the window alone counts
     */
    boundary?: PopoverBoundary | null;
    horizontalAlign?: "left" | "right" | "auto";
    /**
     * The side it opens on: above, below, or whichever has more room. Given one, it opens there while
     * it fits, else on the side with more room: with an `anchor` while all of it fits, on a
     * DropdownWrapper while a short list would. On an `anchor` it then keeps its side while all of it
     * fits there. Typing in it never moves it to the other, but what was typed counts once the room
     * around it changes by 4rem or more, as a keyboard's going does. Default is `"auto"`
     */
    verticalAlign?: "top" | "bottom" | "auto";
    /**
     * How tall all of it may get, its padding and all, as a CSS length (`"20rem"`): for a box someone
     * writes in, which opens at one line and grows. It takes its side as though it were that tall
     * already, so it opens where it has room to grow, or on the side with more when neither has
     * enough. On a DropdownWrapper it stands in for the short list when it is taller. It limits no
     * height and holds no room open. A percentage counts as nothing. Default: only what is in it counts
     */
    growsTo?: string;
    width?: string;
    title?: string;
    caption?: string;
    role?: HTMLAttributes<HTMLElement>["role"];
    isOpen?: boolean | null;
    /**
     * How far its items sit from its sides: `even`, 8px; `tight`, 6px on both; `tight-left` or
     * `tight-right`, 6px on that side. Default is `"even"`
     */
    padding?: "even" | "tight" | "tight-left" | "tight-right";
    /**
     * A control outside its DropdownWrapper that opens it too, such as a date field's input, an
     * editor whose block opens it, or a message box whose slash command opens it. Closing hands
     * focus back to it when it had focus as the popover opened, or when the wrapper holds no
     * control of its own. Captured as it opens, so a change while it's open applies from its next
     * opening; read again as it closes only when nothing was captured. Default: the wrapper's own
     * trigger, or with an `anchor`, whatever had focus as it opened
     */
    opener?: HTMLElement | null;
    /**
     * Whether a press outside it leaves it open, given the element pressed: a click that begins or
     * ends there, a right-click, or a press in an iframe. A menu open above it still closes on that
     * press. `js-tg-nohide-dropdown` on what is pressed does the same for every popover at once.
     */
    keepOpenOn?: (pressed: Element) => boolean;
    /**
     * Whether a press on a button in it closes it. False leaves it open until Escape, a press
     * outside or the app closes it; a pick in a Menu in it still does. Default is `true`
     */
    closeOnPick?: boolean;
    /**
     * Whether it closes once the `anchor` it hangs from is out of view: scrolled away, or behind a
     * divider. False keeps it open, as a half-written comment wants, at the edge of its `boundary`, or
     * of the window, that the anchor went behind, and takes it back as the anchor comes back. Where
     * the anchor scrolls in a panel, give that panel as the boundary. An anchor out of the page still
     * closes it. Default is `true`
     */
    closeOutOfView?: boolean;
    /**
     * Runs once as it closes itself, while what is in it can still be read, with why: `escape`;
     * `outside`, a press outside it; `picked`, a menu's pick or a button in it; `tab-out`, Tab out
     * of a menu; `anchor-gone`, what it hangs from out of the page or of view. A close by the app's
     * own code (`isOpen` set to false, hideDropdown) runs nothing.
     */
    onclose?: (reason: PopoverCloseReason) => void;
    children?: Snippet;
    class?: string;
  } & Omit<HTMLAttributes<HTMLSpanElement>, "children" | "class" | "onclose" | "role">;

  let {
    anchor,
    boundary = undefined,
    horizontalAlign = "auto",
    verticalAlign = "auto",
    growsTo = undefined,
    width = undefined,
    title = undefined,
    caption = undefined,
    role = "menu",
    class: classes = "",
    children,
    isOpen = $bindable(null),
    padding = "even",
    opener = null,
    keepOpenOn = undefined,
    closeOnPick = true,
    closeOutOfView = true,
    onclose = undefined,
    ...props
  }: Props = $props();

  const component_id = $props.id();
  const wrapper_context = getContext() as DropdownContext | undefined;
  const own_context: DropdownContext = $state({
    showing: false,
    id: component_id,
    open_source: "keyboard"
  });

  let is_anchored = $derived(anchor !== undefined);
  // Hung from an anchor, it shares nothing with a wrapper around it, such as one whose own popover
  // it is written in.
  let context = $derived(is_anchored || !wrapper_context ? own_context : wrapper_context);

  let id = $derived(context.id || component_id);
  const overlay_owner = Symbol("dropdown-popover");
  let parent_element = $state<HTMLDivElement>();
  let surface_element: HTMLSpanElement | undefined = $state();
  let active = $derived((!is_anchored && app.dropdownId === id) || isOpen === true);

  // What it hung from is gone: closed by nobody, so focus shows its ring where it lands.
  function closeWithAnchor() {
    sayClosing("anchor-gone");
    isOpen = false;
  }

  // Ahead of the close itself, so the app reads what is in it as the person left it.
  function sayClosing(reason: PopoverCloseReason) {
    if (active) onclose?.(reason);
  }

  function closePopover(reason: PopoverCloseReason) {
    sayClosing(reason);
    is_closed_by_person = true;
    // A later programmatic open (for example a global shortcut) has keyboard semantics unless its
    // trigger supplies a fresh pointer/hover source before opening.
    context.open_source = "keyboard";
    hideDropdown(id);
    isOpen = false;
  }

  initPopoverContext({
    isActive: () => active,
    getOpenSource: () => context.open_source,
    close: closePopover,
    getBoundary: () => boundary
  });

  let open_below = $state(true);
  // The side of the trigger it is anchored to: it grows from that corner.
  let anchored_side: "left" | "right" | "center" = $state("left");
  let grow_origin = $derived(`${open_below ? "top" : "bottom"} ${anchored_side}`);
  let fixed_style = $state("");

  $effect(() => {
    if (!active) return;

    return registerOverlay(overlay_owner, {
      getElement: () => surface_element
    });
  });

  // However it closes (Esc, a pick, a click outside on nothing that takes focus, or code from
  // outside: hideDropdown, its trigger switched off), focus that was in it goes back to the control
  // that opened it, or near that control's place when it is gone or can't take focus
  // (focus-return.js), never to the page.
  let trigger: HTMLElement | null = null;
  let trigger_place: FocusPlace | null = null;
  // What in it took focus last, while focus is still in it, so a popover taken down with focus
  // inside (its row removed) still hands focus on.
  let focused_inside: Element | null = null;
  // The control in its wrapper with focus (its trigger, focus handed back), and where it sits, so a
  // row taken away later (a delete's answer) still hands focus on to the next.
  let focused_in_wrapper: HTMLElement | null = null;
  let wrapper_focus_place: FocusPlace | null = null;
  // How a click outside closed it: from what had focus in it, and whether the press landed on a
  // control (a field, a button), which acts and keeps focus off the trigger whether or not the
  // browser gave it focus (Safari gives a pressed button none). `isGoingDown` for a right-click,
  // which closes it before the browser has moved focus for the press.
  let click_close: { from: Element | null; isOnControl: boolean; isGoingDown?: boolean } | null =
    null;
  let is_press_on_control = false;
  // Closed through its own close (Esc, a pick, Tab out, a click outside), not code's hideDropdown.
  let is_closed_by_person = false;
  let was_active = false;

  function findWrapper() {
    return is_anchored ? null : (parent_element?.closest(".tg-dropdown-wrapper") ?? null);
  }

  // Hung from an anchor, it was opened by whatever had focus then, or by a press on the anchor that
  // gave it none, as Safari gives a pressed button none.
  function findTrigger() {
    if (!is_anchored || opener) {
      return findDropdownTrigger(findWrapper(), parent_element, opener);
    }

    const focused = document.activeElement;

    if (
      focused instanceof HTMLElement &&
      focused !== document.body &&
      !parent_element?.contains(focused)
    ) {
      return focused;
    }

    if (anchor instanceof HTMLElement && anchor.tabIndex >= 0) return anchor;

    return anchor instanceof Element ? findDropdownTrigger(anchor, parent_element) : null;
  }

  function readTrigger() {
    trigger = findTrigger();
    trigger_place = trigger ? readFocusPlace(trigger) : null;
  }

  // A Menu's trigger takes focus back with no ring when the person closed it (Esc, a pick, a click
  // outside), as the ring would only flash; closed by code later, it shows where focus went.
  function readClosed(focused: Element, is_by_person: boolean) {
    if (!trigger) readTrigger();
    if (trigger?.isConnected) trigger_place = readFocusPlace(trigger);

    return {
      trigger,
      place: trigger_place,
      popover: parent_element,
      isRestingLook: is_by_person && Boolean(focused.closest(".tg-menu"))
    };
  }

  // Ahead of the DOM, so focus is read inside the popover before it starts to leave.
  $effect.pre(() => {
    const is_active = active;

    untrack(() => {
      if (is_active === was_active) return;

      const closed_by_click = click_close;
      const is_by_person = is_closed_by_person;

      was_active = is_active;
      focused_inside = null;
      click_close = null;
      is_closed_by_person = false;

      if (is_active) {
        readTrigger();
        return;
      }

      if (closed_by_click?.isOnControl) return;

      const focused = document.activeElement;
      const left_from =
        focused && parent_element?.contains(focused) ? focused : (closed_by_click?.from ?? null);

      if (!left_from) return;

      const closed = readClosed(left_from, is_by_person);

      function returnFocus() {
        // Opened again meanwhile: it holds focus as it opens.
        if (!active) returnDropdownFocus(closed);
      }

      // Handed back ahead of the press's own move, focus would go to the page after all.
      if (closed_by_click?.isGoingDown) setTimeout(returnFocus);
      else tick().then(returnFocus);
    });
  });

  // Taken down open with focus inside, or with focus on its trigger (its row removed). A page change
  // resets focus itself.
  // Both stay null on the server, which renders it and takes it down with no focus.
  onDestroy(() => {
    if (!focused_inside && !focused_in_wrapper) return;
    if (navigating.to) return;

    if (focused_inside) {
      const closed = readClosed(focused_inside, false);

      tick().then(() => returnDropdownFocus(closed));
      return;
    }

    const closed = {
      trigger: focused_in_wrapper,
      place: wrapper_focus_place,
      popover: parent_element,
      isRestingLook: false
    };

    tick().then(() => returnDropdownFocus(closed));
  });

  function trackWrapperFocus(wrapper: HTMLElement) {
    return [
      on(wrapper, "focusin", (event) => {
        const target = event.target;

        if (!(target instanceof HTMLElement) || parent_element?.contains(target)) return;

        focused_in_wrapper = target;
        wrapper_focus_place = readFocusPlace(target);
      }),
      on(wrapper, "focusout", (event) => {
        const target = event.target;

        if (target !== focused_in_wrapper) return;

        // Moved on to another control: its own focusin, or the popover's, reads it.
        if (event.relatedTarget instanceof Element) {
          focused_in_wrapper = null;
          return;
        }

        // Focus to nowhere: a click on nothing, or the control taken out of the page, which
        // Chromium blurs while it is still in it. Read once that's done: one taken out keeps it,
        // so its going hands focus on.
        queueMicrotask(() => {
          if (focused_in_wrapper !== target || !(target instanceof Element)) return;
          if (target.isConnected && document.activeElement !== target) focused_in_wrapper = null;
        });
      })
    ];
  }

  function trackFocusInside(surface: HTMLElement) {
    const stop_listening = [
      on(surface, "focusin", (event) => {
        if (event.target instanceof Element) focused_inside = event.target;
      }),
      on(surface, "focusout", (event) => {
        // Focus moved to a control outside; one taken out of the page moves nowhere.
        if (event.relatedTarget instanceof Element && !surface.contains(event.relatedTarget)) {
          focused_inside = null;
        }
      })
    ];

    return () => {
      for (const stop of stop_listening) stop();
    };
  }

  // Below this much room on its side (in rem), a popover opens on the other side if that has more.
  const POPOVER_CRAMPED_ROOM_REM = 12;

  // The sides it took when last placed, and the one it was told, null until it is placed. Following
  // an anchor past the middle of the window, it would jump from one side of it to the other, so it
  // keeps its side while it still fits there.
  let kept_sides: { isBelow: boolean; isRight: boolean; told: typeof verticalAlign } | null = null;

  type SideRoom = { above: number; below: number };

  // The room on each side of what it hangs from when last placed.
  let placed_room: SideRoom = { above: 0, below: 0 };

  // Its size ahead of what someone typed in it, null while nothing typed is left to leave out. On an
  // anchor its size chooses its side, and the box being typed in would jump away to the other: it
  // scrolls on the side it took instead. That holds only in the `room` it had as the typing began:
  // once that has changed, all of it counts, and the next key takes both afresh.
  let untyped_size: { width: number; height: number; room: SideRoom } | null = null;

  // How much that room must change to count (in rem). Less, such as a phone's row of suggested words
  // coming or going or the page moving by a line, would throw a box to the other side mid-word.
  const ROOM_CHANGE_REM = 4;

  function readRoomChange(from: SideRoom, to: SideRoom) {
    return Math.max(Math.abs(to.above - from.above), Math.abs(to.below - from.below));
  }

  function readBox() {
    return anchor ? readAnchor(anchor)?.box : findWrapper()?.getBoundingClientRect();
  }

  // The least width what it holds fits in: a list of a set width needs all of it, text only its
  // longest word. Given a `width`, it is that width.
  let content_width = 0;

  // Against the window's far edge it has no room at all, so it is only as wide as it must be. A set
  // width keeps to the least and most its classes allow.
  function readContentWidth(surface: HTMLElement, set_width: string | undefined) {
    const { left, right, width: placed_width, minWidth, maxWidth } = surface.style;

    Object.assign(surface.style, {
      left: "100%",
      right: "auto",
      width: set_width ?? "",
      minWidth: set_width ? "" : "0",
      maxWidth: set_width ? "" : "none"
    });

    const least_width = surface.offsetWidth;

    Object.assign(surface.style, { left, right, width: placed_width, minWidth, maxWidth });

    return least_width;
  }

  // Read as it opens, and again as its set width changes (a chart card's, as the card resizes) or
  // what it holds does (the Filter menu's fields give way to a field's own, wider, list).
  function fitContent(set_width: string | undefined) {
    return (surface: HTMLElement) => {
      function fit() {
        const next_width = readContentWidth(surface, set_width);

        if (next_width === content_width) return;

        content_width = next_width;
        computePosition();
      }

      const observer = new MutationObserver(fit);

      untrack(fit);
      observer.observe(surface, { childList: true, subtree: true });

      return () => observer.disconnect();
    };
  }

  function readWidth(surface: HTMLElement) {
    return Math.max(surface.offsetWidth, content_width);
  }

  // How tall all of it is in the width it is about to have, where its text can wrap onto more lines
  // than in the one it has now.
  function readHeightIn(surface: HTMLElement, width_style: string) {
    const { cssText } = surface.style;

    if (cssText.includes(width_style)) return surface.scrollHeight;

    surface.style.cssText = `${cssText} width: auto; ${width_style}`;

    const height = surface.scrollHeight;

    surface.style.cssText = cssText;

    return height;
  }

  // In pixels, whatever unit it was given in; 0 when it says nothing.
  function readGrowsTo() {
    if (!growsTo || !surface_element) return 0;

    return parseFloat(getComputedStyle(surface_element).getPropertyValue("--tg-grows-to"));
  }

  // On an anchor, what loads into it as it's open can move it to the side where all of it fits.
  function followOwnHeight(surface: HTMLElement) {
    if (!is_anchored) return;

    function countAll() {
      untyped_size = null;
      computePosition();
    }

    const typing = followTyping(surface, {
      onbefore() {
        untyped_size ??= {
          width: readWidth(surface),
          height: surface.scrollHeight,
          room: placed_room
        };
      },
      onemptyorgone: countAll
    });

    const stop_following = followBox(
      () => new DOMRect(0, 0, 0, surface.scrollHeight),
      () => {
        // Fading out, it stays where it was.
        if (!active) return;

        if (typing.isAtWork()) computePosition();
        else countAll();
      }
    );

    return () => {
      typing.stop();
      stop_following();
      untyped_size = null;
    };
  }

  function computePosition() {
    const rect = readBox();

    if (!rect) {
      // Nothing to hang from yet: drawn, it would show for a moment in a corner of its own.
      if (is_anchored && !kept_sides) fixed_style = "visibility: hidden;";

      return;
    }

    const is_point = is_anchored && rect.width === 0 && rect.height === 0;
    // At a point it opens as a system's own menu does: right at the pointer, down and to the right
    // while it fits.
    const gap = is_point ? 2 : 8;
    const gutter = 8;
    const within = readBoundary(boundary);
    const around = readRoomAround(rect, within);
    // Left open out of view, it waits at the edge its anchor went behind. Any other goes out with it.
    const is_waiting = is_anchored && !closeOutOfView;
    const hang_above = is_waiting ? Math.min(around.hang_above, around.bottom) : around.hang_above;
    const hang_below = is_waiting ? Math.max(around.hang_below, around.top) : around.hang_below;
    const room_below = around.bottom - hang_below - gap - gutter;
    const room_above = hang_above - around.top - gap - gutter;
    const root_font_size = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const kept = is_anchored ? kept_sides : null;

    placed_room = { above: room_above, below: room_below };

    // Counted from as the typing began, so small changes add up.
    if (
      untyped_size &&
      readRoomChange(untyped_size.room, placed_room) >= ROOM_CHANGE_REM * root_font_size
    ) {
      untyped_size = null;
    }

    // Match trigger width as a floor, let content grow past it when needed (calendar, multi-column
    // menu). Floor at 14rem so tiny icon triggers stay readable — this duplicates `min-w-56` from
    // the class list because inline-style specificity beats the class otherwise. It is read in rem,
    // as the class is, so at the App's smaller --ui-scale the floor shrinks with the content
    // instead of leaving an empty strip beside it. An anchor is no trigger, and can be as wide as a
    // row or a paragraph, so there the floor is 14rem alone.
    const floor_width = 14 * root_font_size;
    const min_w = Math.max(is_anchored ? 0 : rect.width, floor_width);

    // An anchor can be partly past the room's edge, dragged or scrolled there, and a wrapper past
    // its boundary's; it stays inside.
    const is_held = is_anchored || within !== null;
    const left = is_held ? Math.max(around.left + gutter, rect.left) : rect.left;
    const right = is_held ? Math.min(around.right - gutter, rect.right) : rect.right;
    const room_rightward = around.right - left - gutter;
    const room_leftward = right - around.left - gutter;
    // Drawn, it is never wider than its room, so what it holds counts too: grown past that room, it
    // no longer fits on the side it keeps.
    const own_width =
      is_anchored && surface_element
        ? Math.min(readWidth(surface_element), untyped_size?.width ?? Infinity)
        : 0;

    // Horizontal: explicit wins, auto compares available space
    let align_right;

    if (horizontalAlign === "right") align_right = true;
    else if (horizontalAlign === "left") align_right = false;
    else if (kept && (kept.isRight ? room_leftward : room_rightward) >= own_width)
      align_right = kept.isRight;
    else if (is_point) align_right = room_rightward < own_width && room_leftward > room_rightward;
    else align_right = around.right - rect.right <= rect.left - around.left;

    // Right-align: popover right edge at trigger right edge, growing leftward.
    // Left-align: popover left edge at trigger left edge, growing rightward.
    // `room` is how much width that direction has before the edge of its room, less a gutter so the
    // popover never sits flush against the edge.
    let h_style = align_right ? `right: ${window.innerWidth - right}px;` : `left: ${left}px;`;
    let room = align_right ? room_leftward : room_rightward;

    anchored_side = align_right ? "right" : "left";

    const whole_room = Math.max(0, around.right - around.left - gutter * 2);
    const at_left_edge = `left: ${around.left + gutter}px;`;
    const at_right_edge = `right: ${window.innerWidth - around.right + gutter}px;`;
    const is_side_set = horizontalAlign === "left" || horizontalAlign === "right";
    const needed_width = width ? content_width : Math.max(content_width, floor_width);

    if (!is_side_set && room_leftward < min_w && room_rightward < min_w) {
      // Neither direction has room for the popover's own minimum width: stop anchoring and clamp
      // into the room between equal gutters, which reads as centered at phone width.
      h_style = at_left_edge;
      room = whole_room;
      anchored_side = "center";
    } else if (Math.ceil(room) < needed_width) {
      // It doesn't fit on the side it was given, or on the roomier one: it keeps its full width (its
      // `width`, or what a filter's list needs) and slides inward, up to the gutter.
      h_style = align_right ? at_left_edge : at_right_edge;
      room = Math.min(needed_width, whole_room);
      anchored_side = "center";
    }

    // Without an explicit `width` the popover is shrink-to-fit: min(max-content, available space).
    // `max-width` pins that available space to the room minus a gutter. Relying on the implicit
    // shrink-to-fit cap instead was the bug behind the off-screen menu: it stops the popover at the
    // hard viewport edge with no gutter, and the min-width floor overrides even that, so a trigger
    // near one edge threw content past the opposite edge. Both bounds come from the same room as
    // the offsets above.
    // min-width is capped by the same room so the floor can never reintroduce an overflow.
    // TODO(anchor-positioning): once Safari 18.7 ages out (~June 2027) the
    // whole computePosition() can be replaced with `position-anchor` + `anchor()`
    // / `anchor-size(width)` in pure CSS.
    let w_style = `min-width: ${Math.min(min_w, room)}px; max-width: ${room}px;`;

    // A set width stands, unless the room is narrower.
    if (width && content_width > whole_room) {
      w_style = `width: ${whole_room}px; min-width: 0;`;
    } else if (width) {
      w_style = `width: ${width};`;
    }

    // On an anchor all of it counts, whatever its height, but for what is being typed in it.
    const own_height =
      is_anchored && surface_element
        ? Math.min(readHeightIn(surface_element, w_style), untyped_size?.height ?? Infinity)
        : Infinity;

    const short_list = POPOVER_CRAMPED_ROOM_REM * root_font_size;
    const needed_room = Math.max(is_anchored ? own_height : short_list, readGrowsTo());
    // Half written, it has taken its side with the room to grow: that counted again here, a pixel
    // less would throw it to the other mid-word.
    const kept_room = untyped_size ? own_height : needed_room;
    const is_side_kept = kept !== null && kept.told === verticalAlign;

    // Vertical: explicit wins while its side has the room it needs, all of its height on an anchor or
    // enough for a short list on a wrapper, or what it may grow to where that is more; else, as auto
    // does, the side with more, which is the one all of it fits on if either is.
    if (is_side_kept && (kept.isBelow ? room_below : room_above) >= kept_room)
      open_below = kept.isBelow;
    else if (verticalAlign === "top")
      open_below = room_above < needed_room && room_below > room_above;
    else if (verticalAlign === "bottom")
      open_below = room_below >= needed_room || room_below >= room_above;
    else open_below = room_below >= room_above || (is_point && room_below >= needed_room);

    kept_sides = { isBelow: open_below, isRight: align_right, told: verticalAlign };

    const side_room = open_below ? room_below : room_above;
    // An anchor about as tall as the room (a long selection) leaves some on neither side: it sits
    // over the anchor, along the room's bottom edge.
    const is_over_anchor = is_anchored && side_room < Math.min(own_height, short_list) / 2;

    // When opening below: anchor top to bottom of trigger
    // When opening above: anchor bottom to top of trigger (popover grows upward)
    let v_style = open_below
      ? `top: ${hang_below + gap}px;`
      : `bottom: ${window.innerHeight - hang_above + gap}px;`;

    if (is_over_anchor) v_style = `bottom: ${window.innerHeight - around.bottom + gutter}px;`;

    // It grows to show every row up to the room on the side it opens, as a macOS menu does, and
    // scrolls only past that, so a short window never cuts off its bottom.
    const height_room = is_over_anchor
      ? around.bottom - around.top - gutter * 2
      : Math.max(0, side_room);

    fixed_style = `${v_style} ${h_style} ${w_style} --tg-popover-room: ${height_room}px;`;
  }

  // It looks at its anchor only while it's open. Ahead of the effect that places it, so each opening
  // and each new anchor chooses its sides afresh.
  $effect(() => {
    if (!active || !is_anchored) return;

    kept_sides = null;
    // Opened by the press now under way (a right-click, words being selected), or moved by it to
    // another anchor: that press ends outside it without being a press outside it.
    is_press_spent = true;

    if (!anchor) {
      untrack(closeWithAnchor);
      return;
    }

    return followAnchor(anchor, {
      onmove: computePosition,
      ongone: closeWithAnchor,
      staysOutOfView: () => !closeOutOfView
    });
  });

  $effect(() => {
    if (active) {
      computePosition();
    }
  });

  $effect(() => {
    if (!active) return;

    return watchWindowRoom(computePosition);
  });

  $effect(() => {
    if (!active || !boundary) return;

    return followBoundary(boundary, computePosition);
  });

  let resize_observer = null as ResizeObserver | null;

  onMount(() => {
    // Recompute position when the trigger wrapper resizes (e.g. tag input
    // wrapping to a new row, async content loading into the trigger).
    const wrapper = findWrapper();

    if (wrapper && typeof ResizeObserver !== "undefined") {
      resize_observer = new ResizeObserver(() => {
        if (active) computePosition();
      });

      resize_observer.observe(wrapper);
    }

    // The application layout scrolls an inner content surface rather than the window. Capture
    // every element scroll so fixed popovers remain anchored to their trigger in either layout.
    document.addEventListener("scroll", onscroll, true);

    const stop_tracking = wrapper instanceof HTMLElement ? trackWrapperFocus(wrapper) : [];

    return () => {
      resize_observer?.disconnect();
      document.removeEventListener("scroll", onscroll, true);

      for (const stop of stop_tracking) stop();
    };
  });

  function onscroll() {
    if (active) computePosition();
  }

  // A window resize moves the trigger without resizing it, so its observer never fires. A width set
  // in the window's own units changes with it.
  function onresize() {
    if (!active) return;
    if (surface_element) content_width = readContentWidth(surface_element, width);

    computePosition();
  }

  function onmouseup(event: MouseEvent) {
    const is_from_inside = is_press_from_inside;
    const is_spent = is_press_spent;
    const is_from_let_off = is_press_let_off;

    is_press_from_inside = false;
    is_press_spent = false;
    is_press_let_off = false;

    if (!active || is_spent || !claimOverlayPointerDismiss(event, overlay_owner)) return;

    const target = event.target as HTMLElement;
    const is_inside = Boolean(surface_element?.contains(target));
    const wrapper = parent_element?.closest(".tg-dropdown-wrapper");

    // A press that began inside (selecting its text, a drag) and ends past its edge is not a press
    // outside it.
    if (is_from_inside && !is_inside) return;
    if (is_inside && target.closest(".tg-dropdown-wrapper") !== wrapper) return;
    if (is_from_let_off || isLeftOpenBy(target)) return;

    if (is_inside) {
      if (closeOnPick && target.closest("button") && !target.closest(".tg-menu")) {
        closePopover("picked");
      }

      return;
    }

    if (isPressOnAnchor(target)) return;

    click_close = { from: focused_inside, isOnControl: is_press_on_control };
    closePopover("outside");
  }

  // A press inside an iframe reaches no listener here: the page only loses focus to the frame. Read
  // once the browser has moved it, since another app taking focus leaves the page's own where it was
  // and closes nothing. The frame keeps the focus its press gave it.
  function onblur(event: FocusEvent) {
    if (!active) return;

    setTimeout(() => {
      const frame = document.activeElement;

      if (!active || !(frame instanceof HTMLIFrameElement)) return;
      if (surface_element?.contains(frame) || isLeftOpenBy(frame)) return;
      if (!claimOverlayPointerDismiss(event, overlay_owner)) return;

      click_close = { from: focused_inside, isOnControl: true };
      closePopover("outside");
    });
  }

  function ownsKeyboardEvent(event: KeyboardEvent) {
    // Hung from an anchor, it can be opened from anywhere.
    if (is_anchored) return true;

    const wrapper = parent_element?.closest(".tg-dropdown-wrapper");

    return (
      wrapper instanceof Element &&
      event.target instanceof Element &&
      event.target.closest(".tg-dropdown-wrapper") === wrapper
    );
  }

  function onkeydown(event: KeyboardEvent) {
    if (ownsKeyboardEvent(event)) context.open_source = "keyboard";

    if (event.key === "Escape" && active) {
      if (!claimOverlayEscape(event, overlay_owner)) return;

      closePopover("escape");
    }
  }

  function onkeydowncapture(event: KeyboardEvent) {
    if (
      event.key !== "Escape" ||
      !active ||
      (event.target instanceof Node && surface_element?.contains(event.target))
    ) {
      return;
    }

    if (!claimOverlayEscape(event, overlay_owner)) return;

    closePopover("escape");
  }

  // Tab or Shift-Tab out of a menu closes it, focus moving on, as a menu button's menu does; Tab
  // between a popover's menus and its other controls keeps it open. A dialog stays open.
  function closeOnTabOut(surface: HTMLElement) {
    let is_tab_pending = false;

    const stop_listening = [
      on(surface, "keydown", (event) => (is_tab_pending = event.key === "Tab"), { capture: true }),
      on(surface, "focusout", (event) => {
        const was_tab = is_tab_pending;

        is_tab_pending = false;

        if (!was_tab || role === "dialog") return;
        if (event.relatedTarget instanceof Node && surface.contains(event.relatedTarget)) return;
        if (role !== "menu" && !surface.querySelector("[role='menu']")) return;

        closePopover("tab-out");
      })
    ];

    return () => {
      for (const stop of stop_listening) stop();
    };
  }

  // Whether the press now under way began inside the open popover.
  let is_press_from_inside = false;
  // Whether that press closes nothing as it ends: a right-click, which closes as it goes down, or
  // hung from an anchor, a press begun before it opened, or before it moved to the anchor it has now.
  let is_press_spent = false;
  // Whether it began on something that leaves this one open, wherever it ends: what is let off, what
  // `keepOpenOn` says yes to, or a SplitView's divider, which moves what is beside it, so one hung
  // from an anchor follows. An ordinary dropdown doesn't follow its button there, so it closes.
  let is_press_let_off = false;

  function isLeftOpenBy(target: EventTarget | null) {
    return isPressLetOff(target, { popover: surface_element, keepOpenOn });
  }

  function isOnDivider(target: EventTarget | null) {
    return target instanceof Element && target.closest("[data-tg-resize-handle]") !== null;
  }

  // On its trigger, or on the element it hangs from, whose own click opens and closes it.
  function isPressOnAnchor(target: Element) {
    return Boolean(
      target.closest(`#${id}`) || (anchor instanceof Element && anchor.contains(target))
    );
  }

  // A right-click outside closes it as it goes down, ahead of the menu it asks for: a Mac's own takes
  // the button's release, and one hung from an anchor can be this same one somewhere else.
  function closeOnRightClick(event: PointerEvent) {
    const is_right_click = event.button === 2 || (IS_MAC && event.button === 0 && event.ctrlKey);

    if (!active || !is_right_click) return;

    // On every open popover, so its release never closes the one under the one it closed.
    is_press_spent = true;

    if (is_press_from_inside || is_press_let_off) return;
    if (!(event.target instanceof Element) || isPressOnAnchor(event.target)) return;
    if (!claimOverlayPointerDismiss(event, overlay_owner)) return;

    click_close = {
      from: focused_inside,
      isOnControl: is_press_on_control,
      isGoingDown: true
    };

    closePopover("outside");

    if (is_anchored) context.open_source = "pointer";
  }

  function onpointerdown(event: PointerEvent) {
    const wrapper = findWrapper();

    is_press_spent = is_anchored && !active;
    is_press_from_inside = Boolean(
      active && event.target instanceof Node && surface_element?.contains(event.target)
    );

    is_press_on_control = isPressOnControl(event.target);
    is_press_let_off =
      active && ((is_anchored && isOnDivider(event.target)) || isLeftOpenBy(event.target));

    if (is_anchored || (event.target instanceof Node && wrapper?.contains(event.target))) {
      context.open_source = "pointer";
    }

    closeOnRightClick(event);
  }
</script>

<svelte:window
  {onmouseup}
  {onblur}
  {onkeydowncapture}
  {onkeydown}
  {onpointerdown}
  {onscroll}
  {onresize}
/>

<!-- With no wrapper to size it, it takes no place of its own where it is written. -->
<div
  class={["js-tg-popover text-left", is_anchored ? "contents" : "relative block w-full"]}
  bind:this={parent_element}
>
  {#if active}
    <span
      bind:this={surface_element}
      data-tg-popover-surface
      in:motionScale={{ spring: "snappy" }}
      out:motionFade={{ duration: "quick" }}
      {id}
      class={merge(
        "fixed z-50 flex max-h-[var(--tg-popover-room,24rem)] min-w-56 cursor-pointer flex-col overflow-y-scroll rounded-md bg-background-100 py-2 pr-[var(--tg-padding-right,0.5rem)] pl-[var(--tg-padding-left,0.5rem)] text-left shadow-lg ring-1 ring-gray-alpha-400 focus:outline-hidden",
        // Its own text, never what it inherits from where its dropdown sits (a nowrap table cell,
        // an uppercase heading).
        "text-sm leading-normal font-normal tracking-normal whitespace-normal text-gray-1000 normal-case not-italic",
        classes
      )}
      style={fixed_style}
      style:--tg-padding-left={readPaddingSides(padding).left}
      style:--tg-padding-right={readPaddingSides(padding).right}
      style:--tg-grows-to={growsTo}
      style:transform-origin={grow_origin}
      {role}
      aria-orientation={role === "menu" ? "vertical" : undefined}
      aria-labelledby={role === "menu" ? "menu-button" : undefined}
      tabindex="-1"
      {...props}
      {@attach closeOnTabOut}
      {@attach trackFocusInside}
      {@attach fitContent(width)}
      {@attach followOwnHeight}
    >
      {#if title || caption}
        <div data-tg-dropdown-heading class="pt-1" role="none">
          <!-- Each line is its own condition: rendering both whenever either is set left a heading
          that carries only a title trailing an empty line. -->
          {#if title}
            <p class="text-sm font-semibold text-gray-1000" role="none">{title}</p>
          {/if}
          {#if caption}
            <p class="truncate text-sm font-medium text-gray-900" role="none">{caption}</p>
          {/if}
        </div>
      {/if}

      {#if title || caption}
        <Divider class="mt-3 mb-2" />
      {/if}

      {@render children?.()}
    </span>
  {/if}
</div>

<style>
  /* Registered as a length, so growsTo reads back in pixels with nothing laid out to measure it, which
     would lose a half-written box its scroll. Not inherited: a popover in another has its own. */
  @property --tg-grows-to {
    syntax: "<length>";
    inherits: false;
    initial-value: 0px;
  }

  /* A trigger a menu hands focus back to keeps its look at rest (focus-return.js). The arrow keys
     that walked the menu set the keyboard flag, and the trigger's ring under it
     (`[data-keyboard] .x:focus-visible`) would outrank a plain attribute rule. */
  :global(button[data-tg-menu-restored-focus]:focus-visible),
  :global(a[data-tg-menu-restored-focus]:focus-visible),
  :global([data-keyboard] button[data-tg-menu-restored-focus]:focus-visible),
  :global([data-keyboard] a[data-tg-menu-restored-focus]:focus-visible) {
    box-shadow: var(--tg-menu-resting-box-shadow);
  }
</style>
