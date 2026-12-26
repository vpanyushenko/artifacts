<script lang="ts">
  import { navigating } from "$app/state";
  import { onDestroy, onMount, tick, untrack } from "svelte";
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { on } from "svelte/events";
  import { app, Divider, hideDropdown } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { motionFade, motionScale } from "../../utils/motion.js";
  import {
    claimOverlayEscape,
    claimOverlayPointerDismiss,
    registerOverlay
  } from "../../utils/overlay-stack.js";
  import { readPaddingSides } from "../../utils/padding.js";
  import { getContext, initPopoverContext } from "./context.svelte.js";
  import {
    findDropdownTrigger,
    isPressOnControl,
    readFocusPlace,
    returnDropdownFocus
  } from "./focus-return.js";
  import type { FocusPlace } from "./focus-return.js";

  type Props = {
    horizontalAlign?: "left" | "right" | "auto";
    verticalAlign?: "top" | "bottom" | "auto";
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
     * trigger
     */
    opener?: HTMLElement | null;
    children?: Snippet;
    class?: string;
  } & Omit<HTMLAttributes<HTMLSpanElement>, "children" | "class" | "role">;

  let {
    horizontalAlign = "auto",
    verticalAlign = "auto",
    width = undefined,
    title = undefined,
    caption = undefined,
    role = "menu",
    class: classes = "",
    children,
    isOpen = $bindable(null),
    padding = "even",
    opener = null,
    ...props
  }: Props = $props();

  const context = getContext();

  const component_id = $props.id();
  let id = $derived(context.id || component_id);
  const overlay_owner = Symbol("dropdown-popover");
  let parent_element = $state<HTMLDivElement>();
  let surface_element: HTMLSpanElement | undefined = $state();
  let active = $derived(app.dropdownId === id || isOpen === true);

  function closePopover() {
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
    close: closePopover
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
  // browser gave it focus (Safari gives a pressed button none).
  let click_close: { from: Element | null; isOnControl: boolean } | null = null;
  let is_press_on_control = false;
  // Closed through its own close (Esc, a pick, Tab out, a click outside), not code's hideDropdown.
  let is_closed_by_person = false;
  let was_active = false;

  function readTrigger() {
    trigger = findDropdownTrigger(
      parent_element?.closest(".tg-dropdown-wrapper"),
      parent_element,
      opener
    );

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

      tick().then(() => {
        // Opened again meanwhile: it holds focus as it opens.
        if (!active) returnDropdownFocus(closed);
      });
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

  function computePosition() {
    const wrapper = parent_element?.closest(".tg-dropdown-wrapper");

    if (!wrapper) return;

    const rect = wrapper.getBoundingClientRect();
    const gap = 8;
    const gutter = 8;
    const room_below = window.innerHeight - rect.bottom - gap - gutter;
    const room_above = rect.top - gap - gutter;
    const root_font_size = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const cramped_room = POPOVER_CRAMPED_ROOM_REM * root_font_size;

    // Vertical: explicit wins while its side has room for a short list; auto compares the two sides.
    if (verticalAlign === "top") open_below = room_above < cramped_room && room_below > room_above;
    else if (verticalAlign === "bottom")
      open_below = room_below >= cramped_room || room_below >= room_above;
    else open_below = room_below >= room_above;

    // When opening below: anchor top to bottom of trigger
    // When opening above: anchor bottom to top of trigger (popover grows upward)
    const v_style = open_below
      ? `top: ${rect.bottom + gap}px;`
      : `bottom: ${window.innerHeight - rect.top + gap}px;`;

    // Match trigger width as a floor, let content grow past it when needed (calendar, multi-column
    // menu). Floor at 14rem so tiny icon triggers stay readable — this duplicates `min-w-56` from
    // the class list because inline-style specificity beats the class otherwise. It is read in rem,
    // as the class is, so at the App's smaller --ui-scale the floor shrinks with the content
    // instead of leaving an empty strip beside it.
    const min_w = Math.max(rect.width, 14 * root_font_size);

    // Horizontal: explicit wins, auto compares available space
    let align_right;

    if (horizontalAlign === "right") align_right = true;
    else if (horizontalAlign === "left") align_right = false;
    else align_right = window.innerWidth - rect.right <= rect.left;

    // Right-align: popover right edge at trigger right edge, growing leftward.
    // Left-align: popover left edge at trigger left edge, growing rightward.
    // `room` is how much width that direction has before hitting the viewport, less a gutter so the
    // popover never sits flush against the edge.
    let h_style = align_right
      ? `right: ${window.innerWidth - rect.right}px;`
      : `left: ${rect.left}px;`;

    let room = align_right ? rect.right - gutter : window.innerWidth - rect.left - gutter;

    anchored_side = align_right ? "right" : "left";

    // Neither direction has room for the popover's own minimum width: stop anchoring and clamp into
    // the viewport between equal gutters, which reads as centered at phone width. Auto mode only --
    // an explicit horizontalAlign is the caller's decision and stays authoritative.
    if (horizontalAlign !== "left" && horizontalAlign !== "right") {
      const room_right_anchored = rect.right - gutter;
      const room_left_anchored = window.innerWidth - rect.left - gutter;

      if (room_right_anchored < min_w && room_left_anchored < min_w) {
        h_style = `left: ${gutter}px;`;
        room = window.innerWidth - gutter * 2;
        anchored_side = "center";
      }
    }

    // Without an explicit `width` the popover is shrink-to-fit: min(max-content, available space).
    // `max-width` pins that available space to the viewport minus a gutter. Relying on the implicit
    // shrink-to-fit cap instead was the bug behind the off-screen menu: it stops the popover at the
    // hard viewport edge with no gutter, and the min-width floor overrides even that, so a trigger
    // near one edge threw content past the opposite edge. Both bounds are viewport-derived, matching
    // the assumption the top/left/right/bottom offsets above already make.
    // min-width is capped by the same room so the floor can never reintroduce an overflow.
    // TODO(anchor-positioning): once Safari 18.7 ages out (~June 2027) the
    // whole computePosition() can be replaced with `position-anchor` + `anchor()`
    // / `anchor-size(width)` in pure CSS.
    const w_style = width
      ? `width: ${width};`
      : `min-width: ${Math.min(min_w, room)}px; max-width: ${room}px;`;

    // It grows to show every row up to the room on the side it opens, as a macOS menu does, and
    // scrolls only past that, so a short window never cuts off its bottom.
    const height_room = Math.max(0, open_below ? room_below : room_above);

    fixed_style = `${v_style} ${h_style} ${w_style} --tg-popover-room: ${height_room}px;`;
  }

  $effect(() => {
    if (active) {
      computePosition();
    }
  });

  let resize_observer = null as ResizeObserver | null;

  onMount(() => {
    // Recompute position when the trigger wrapper resizes (e.g. tag input
    // wrapping to a new row, async content loading into the trigger).
    const wrapper = parent_element?.closest(".tg-dropdown-wrapper");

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

  // A window resize moves the trigger without resizing it, so its observer never fires.
  function onresize() {
    if (active) computePosition();
  }

  function onmouseup(event: MouseEvent) {
    const is_from_inside = is_press_from_inside;

    is_press_from_inside = false;

    if (!active || !claimOverlayPointerDismiss(event, overlay_owner)) return;

    const target = event.target as HTMLElement;
    const wrapper = parent_element?.closest(".tg-dropdown-wrapper");

    // A press that began inside (selecting its text, a drag) and ends past its edge is not a press
    // outside it.
    if (is_from_inside && !surface_element?.contains(target)) return;

    if (surface_element?.contains(target) && target.closest(".tg-dropdown-wrapper") !== wrapper)
      return;

    // Activating a label activates its control, so a control that owns its own toggle is exempt
    // through its label too. Without this the label's mouseup dismissed the popover and the click
    // the browser forwards to the control reopened it, so clicking a date field's label never shut
    // its calendar.
    const label = target.closest("label");
    const labelled_control = label instanceof HTMLLabelElement ? label.control : null;

    if (
      target.classList.contains("js-tg-nohide-dropdown") ||
      labelled_control?.classList.contains("js-tg-nohide-dropdown")
    ) {
      return;
    }

    if (
      surface_element?.contains(target) &&
      target.closest("button") &&
      !target.closest(".tg-menu") &&
      !target.closest("button")?.classList.contains("js-tg-nohide-dropdown")
    ) {
      closePopover();
    }

    if (target.closest(`#${id}`)) return;

    if (active) {
      click_close = { from: focused_inside, isOnControl: is_press_on_control };
      closePopover();
    }
  }

  function ownsKeyboardEvent(event: KeyboardEvent) {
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

      closePopover();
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

    closePopover();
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

        closePopover();
      })
    ];

    return () => {
      for (const stop of stop_listening) stop();
    };
  }

  // Whether the press now under way began inside the open popover.
  let is_press_from_inside = false;

  function onpointerdown(event: PointerEvent) {
    const wrapper = parent_element?.closest(".tg-dropdown-wrapper");

    is_press_from_inside = Boolean(
      active && event.target instanceof Node && surface_element?.contains(event.target)
    );

    is_press_on_control = isPressOnControl(event.target);

    if (event.target instanceof Node && wrapper?.contains(event.target)) {
      context.open_source = "pointer";
    }
  }
</script>

<svelte:window {onmouseup} {onkeydowncapture} {onkeydown} {onpointerdown} {onscroll} {onresize} />

<div class="js-tg-popover relative block w-full text-left" bind:this={parent_element}>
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
      style:transform-origin={grow_origin}
      {role}
      aria-orientation={role === "menu" ? "vertical" : undefined}
      aria-labelledby={role === "menu" ? "menu-button" : undefined}
      tabindex="-1"
      {...props}
      {@attach closeOnTabOut}
      {@attach trackFocusInside}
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
