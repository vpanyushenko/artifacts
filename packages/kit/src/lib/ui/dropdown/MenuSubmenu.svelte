<script lang="ts">
  import type { Component, Snippet } from "svelte";
  import { tick, untrack } from "svelte";
  import type { HTMLButtonAttributes } from "svelte/elements";
  import { on } from "svelte/events";
  import { MediaQuery } from "svelte/reactivity";
  import { IconChevronLeft, IconChevronRight, KeyboardShortcut } from "../../index.js";
  import { isComposingKey } from "../../utils/composing.js";
  import { merge } from "../../utils/css.js";
  import { motionFade, motionFly } from "../../utils/motion.js";
  import { readRoomAround, watchWindowRoom } from "../../utils/window-room.js";
  import type { RoomAround } from "../../utils/window-room.js";
  import { followBoundary, readBoundary } from "./anchor.js";
  import { getMenuContext, getPopoverContext, initPopoverContext } from "./context.svelte.js";
  import Menu from "./Menu.svelte";

  type Props = {
    label: string;
    /** Text on the right of the row, before its chevron. */
    caption?: string;
    icon?: Component<{ class?: string }>;
    /** Keys shown beside the chevron, as on a MenuItem; the app registers the shortcut itself. */
    shortcut?: string;
    isDisabled?: boolean;
    /** The sublist: MenuItem, MenuSwitch, MenuStepper and Kit Button items, as in a Menu. */
    children: Snippet;
    class?: string;
  } & Omit<
    HTMLButtonAttributes,
    | "aria-disabled"
    | "aria-expanded"
    | "aria-haspopup"
    | "children"
    | "class"
    | "onclick"
    | "onkeydown"
    | "onpointerenter"
    | "onpointermove"
    | "onpointerleave"
    | "role"
    | "tabindex"
    | "type"
  >;

  let {
    label,
    caption = undefined,
    icon: Icon = undefined,
    shortcut = undefined,
    isDisabled = false,
    children,
    class: classes = "",
    ...row_props
  }: Props = $props();

  type OpenSource = "pointer" | "keyboard" | "hover";

  // Long enough that crossing the row on the way to another opens nothing.
  const HOVER_OPEN_MS = 150;
  // How long a sublist stays once the pointer is on neither its row nor it, nor on its way there.
  const HOVER_CLOSE_MS = 300;
  // Below Tailwind's sm breakpoint a menu beside a menu does not fit, so the sublist takes the
  // menu's place.
  const in_place_query = new MediaQuery("max-width: 639px");
  const PANEL_GAP_PX = 6;
  const GUTTER_PX = 8;

  const parent_popover = getPopoverContext();
  const menu_context = getMenuContext();

  let is_open = $state(false);
  let is_in_place = $derived(in_place_query.current);
  let open_source: OpenSource = $state("pointer");
  let position: { left: number; top: number; max_height?: number } = $state({ left: 0, top: 0 });
  let row: HTMLButtonElement | undefined = $state();
  let panel: HTMLDivElement | undefined = $state();
  // Hidden until placed, so a sublist waiting for its menu to finish growing never shows astray.
  let is_placed = $state(false);
  let hover_timer: ReturnType<typeof setTimeout> | undefined;
  // Given back to the menu when the sublist closes: the menu holds one open sublist.
  let releaseSubmenu: (() => void) | undefined;
  let was_opened_in_place = false;
  // A sublist that replaces another open one shows at once, so moving between rows swaps one list
  // for the next instead of blinking through an empty frame.
  let is_replacing = false;

  // The sublist's Menu answers to this submenu: it is active once the sublist is open and placed
  // (a hidden one could take no focus), takes focus by how it was opened, and a pick in it closes
  // the whole dropdown.
  initPopoverContext({
    isActive: () => is_open && is_placed,
    getOpenSource: () => open_source,
    close: (reason) => {
      if (parent_popover) parent_popover.close(reason);
      else closeSubmenu(false);
    },
    getBoundary: () => parent_popover?.getBoundary()
  });

  // The dropdown opens on its own list next time, never still inside the sublist.
  $effect(() => {
    if (parent_popover && !parent_popover.isActive()) untrack(() => closeSubmenu(false));
  });

  // A sublist never moves between beside its row and in the menu's place while open.
  $effect(() => {
    if (is_open && is_in_place !== was_opened_in_place) untrack(() => closeSubmenu(false));
  });

  $effect(() => {
    if (!menu_context) return;

    menu_context.setSubmenuInPlace(is_open && is_in_place);

    return () => menu_context.setSubmenuInPlace(false);
  });

  // Where the pointer is while the sublist shows beside its row, null once it's out of the window:
  // the gap between them is no element to ask `:hover` of.
  let pointer: { x: number; y: number } | null = null;

  $effect(() => {
    if (!is_open || is_in_place) return;

    const stop_listening = [
      on(window, "pointermove", (event) => (pointer = { x: event.clientX, y: event.clientY }), {
        capture: true
      }),
      on(document.documentElement, "pointerleave", () => (pointer = null))
    ];

    return () => {
      for (const stop of stop_listening) stop();
      pointer = null;
    };
  });

  // The trigger's popover follows its trigger on scroll and resize; the sublist follows its row,
  // and its menu as that resizes.
  $effect(() => {
    if (!is_open || is_in_place) return;

    const follow = () => placePanel();
    const surface = findSurface();
    const observer = new ResizeObserver(follow);

    if (surface) observer.observe(surface);

    document.addEventListener("scroll", follow, true);
    window.addEventListener("resize", follow);

    // Its menu takes its own new place first, so the row is where the sublist should be level with.
    const followMenu = () => tick().then(follow);
    const stop_watching = watchWindowRoom(followMenu);
    const boundary = parent_popover?.getBoundary();
    const stop_following = boundary ? followBoundary(boundary, followMenu) : undefined;

    return () => {
      stop_watching();
      stop_following?.();
      observer.disconnect();
      document.removeEventListener("scroll", follow, true);
      window.removeEventListener("resize", follow);
    };
  });

  // A hover-opened dropdown never takes focus, so neither does its sublist.
  function readPointerSource(): OpenSource {
    return parent_popover?.getOpenSource() === "hover" ? "hover" : "pointer";
  }

  // The menu surface the row is in: the dropdown's popover, or the sublist it sits in.
  function findSurface() {
    return (
      row?.closest("[data-submenu-panel], [data-tg-popover-surface]") ??
      row?.closest('[role="menu"]') ??
      row
    );
  }

  // Beside the row's menu surface, not the row, so a menu of several columns never opens a sublist
  // over a neighbouring column; its first item level with the row; on the left when the right has no
  // room, and up from the bottom when the room is short. The room is its popover's boundary where it
  // fits there on either side of the menu, else the window: over the menu, it would hide its rows.
  function placePanel() {
    const surface = findSurface();

    if (!row || !panel || !surface) return;

    const row_rect = row.getBoundingClientRect();
    const surface_rect = surface.getBoundingClientRect();
    const panel_rect = panel.getBoundingClientRect();
    const padding_top = Number.parseFloat(getComputedStyle(panel).paddingTop || "0");
    const at_right = surface_rect.right + PANEL_GAP_PX;
    const at_left = surface_rect.left - PANEL_GAP_PX - panel_rect.width;

    const fitsRight = (room: RoomAround) => at_right + panel_rect.width <= room.right - GUTTER_PX;

    const fitsLeft = (room: RoomAround) => at_left >= room.left + GUTTER_PX;
    const area = readRoomAround(row_rect, readBoundary(parent_popover?.getBoundary()));
    const room = fitsRight(area) || fitsLeft(area) ? area : readRoomAround(row_rect);
    const left = fitsRight(room) ? at_right : Math.max(room.left + GUTTER_PX, at_left);
    const highest_top = room.top + GUTTER_PX;
    const max_height = room.bottom - GUTTER_PX - highest_top;
    // Its own height, not the one a smaller room cut it to last time.
    const height = Math.min(panel.scrollHeight, max_height);
    const lowest_top = room.bottom - GUTTER_PX - height;
    const top = Math.max(highest_top, Math.min(row_rect.top - padding_top, lowest_top));

    position = { left, top, max_height };
  }

  // Placed once the menu it sits beside has finished growing in: mid-spring the menu's rects are
  // scaled, and a sublist placed by them lands off its row.
  async function placeWhenSettled() {
    const growing = findSurface()?.getAnimations() ?? [];

    if (growing.length) await Promise.allSettled(growing.map((animation) => animation.finished));
    if (!is_open) return;

    placePanel();
    is_placed = true;
  }

  async function openSubmenu(source: OpenSource) {
    clearTimeout(hover_timer);

    if (isDisabled) return;

    open_source = source;

    if (is_open) return;

    was_opened_in_place = is_in_place;
    is_replacing = Boolean(menu_context && menu_context.hasOpenSubmenu());
    is_placed = false;
    is_open = true;
    releaseSubmenu = menu_context
      ? menu_context.claimSubmenu({
          close: () => closeSubmenu(false),
          closeToRow: () => closeSubmenu(true),
          enter: () => openSubmenu("keyboard"),
          isHoverOpened: () => open_source === "hover",
          contains: (node) => Boolean(panel?.contains(node))
        })
      : undefined;

    await tick();

    if (is_in_place) is_placed = true;
    else await placeWhenSettled();
  }

  async function closeSubmenu(should_focus_row: boolean) {
    clearTimeout(hover_timer);

    if (!is_open) return;

    const had_focus = Boolean(panel?.contains(document.activeElement));
    const parent_menu = row?.closest('[role="menu"]');

    releaseSubmenu?.();
    releaseSubmenu = undefined;
    is_open = false;

    if (!should_focus_row && !had_focus) return;

    await tick();

    // Focus left in the closed sublist goes back to its menu, so the arrow keys keep working.
    if (should_focus_row) row?.focus({ preventScroll: true });
    else if (parent_menu instanceof HTMLElement) parent_menu.focus({ preventScroll: true });
  }

  function onrowclick(event: MouseEvent) {
    // Enter and Space click with no pointer detail, and move into the sublist.
    openSubmenu(event.detail === 0 ? "keyboard" : readPointerSource());
  }

  function onrowkeydown(event: KeyboardEvent) {
    if (event.key !== "ArrowRight") return;

    event.preventDefault();
    openSubmenu("keyboard");
  }

  // Where the pointer was last on the row: a move off it toward the sublist is judged from here.
  let last_row_point: { x: number; y: number } | null = null;
  let is_open_pending = false;

  function scheduleOpen() {
    clearTimeout(hover_timer);
    is_open_pending = true;
    hover_timer = setTimeout(() => {
      is_open_pending = false;
      openSubmenu("hover");
    }, HOVER_OPEN_MS);
  }

  function onrowpointerenter(event: PointerEvent) {
    last_row_point = { x: event.clientX, y: event.clientY };

    if (is_in_place || isDisabled || event.pointerType === "touch") return;
    // Crossed on the way to another row's sublist, it opens nothing (see Menu's aim).
    if (menu_context && menu_context.isAimingAt(last_row_point)) return;

    clearTimeout(hover_timer);
    is_open_pending = false;

    if (!is_open) scheduleOpen();
  }

  // A row crossed on the way to another's sublist opens once a move leaves the way there.
  function onrowpointermove(event: PointerEvent) {
    last_row_point = { x: event.clientX, y: event.clientY };

    if (is_in_place || isDisabled || event.pointerType === "touch" || is_open) return;

    if (menu_context && menu_context.isAiming()) {
      clearTimeout(hover_timer);
      is_open_pending = false;
      return;
    }

    if (!is_open_pending) scheduleOpen();
  }

  function isPointerInGap() {
    if (!pointer || !panel || !menu_context) return false;

    return menu_context.isInGap(pointer, panel);
  }

  // Closed once the pointer is neither on its way to the sublist nor on the row, the sublist or the
  // gap between them. Where it is as the wait ends counts, not how it got there; in the gap it is
  // asked again, as nothing says when it leaves one.
  function closeUnlessHeld() {
    hover_timer = setTimeout(() => {
      if (menu_context && menu_context.isAiming()) return closeUnlessHeld();
      if (isPointerInGap()) return closeUnlessHeld();
      if (!panel?.matches(":hover") && !row?.matches(":hover")) closeSubmenu(false);
    }, HOVER_CLOSE_MS);
  }

  function onrowpointerleave(event: PointerEvent) {
    if (is_in_place) return;

    clearTimeout(hover_timer);
    is_open_pending = false;

    if (is_open && panel && menu_context) {
      const to = { x: event.clientX, y: event.clientY };

      menu_context.startAim({ from: last_row_point ?? to, to, panel });
    }

    closeUnlessHeld();
  }

  function onpanelpointerenter() {
    clearTimeout(hover_timer);

    // The pointer is in the sublist now, so the arrow keys walk it.
    if (open_source === "hover") open_source = readPointerSource();
  }

  function onpanelpointerleave() {
    if (is_in_place) return;

    clearTimeout(hover_timer);
    closeUnlessHeld();
  }

  // ← and Escape go back to the row. A key a control in the sublist used (a calendar's day) is its
  // own, and ← in a field moves its caret.
  function onsublistkeydown(event: KeyboardEvent) {
    if (isComposingKey(event)) return;
    if (event.key !== "ArrowLeft" && event.key !== "Escape") return;
    if (event.defaultPrevented) return;

    const target = event.target;
    const is_in_field =
      target instanceof HTMLElement &&
      (target.isContentEditable || target.matches("input, textarea, select"));

    if (event.key === "ArrowLeft" && is_in_field) return;

    event.preventDefault();
    closeSubmenu(true);
  }

  // Beside the row it fades in; in the menu's place it slides in from the right, as a step deeper.
  function introducePanel(node: Element) {
    if (is_replacing) return {};

    return is_in_place
      ? motionFly(node, { duration: "quick", x: 16 })
      : motionFade(node, { duration: "quick" });
  }

  let row_classes = $derived(
    merge(
      "js-tg-nohide-dropdown tg-touch-row text-gray-1000 flex min-h-8 w-full shrink-0 items-start gap-2.5 rounded-md px-2 py-1.5 text-left text-sm font-normal focus:outline-hidden",
      isDisabled ? "cursor-not-allowed opacity-50" : "",
      classes
    )
  );
</script>

<button
  {...row_props}
  bind:this={row}
  type="button"
  role="menuitem"
  aria-haspopup="menu"
  aria-expanded={is_open}
  aria-disabled={isDisabled ? "true" : undefined}
  tabindex="-1"
  data-menu-submenu
  data-shortcut={shortcut || undefined}
  class={row_classes}
  onclick={onrowclick}
  onkeydown={onrowkeydown}
  onpointerenter={onrowpointerenter}
  onpointermove={onrowpointermove}
  onpointerleave={onrowpointerleave}
>
  {#if Icon}
    <span class="flex h-5 w-4 shrink-0 items-center justify-center text-gray-900">
      <Icon class="h-4 w-4" />
    </span>
  {/if}
  <span class="min-w-0 flex-1 leading-5 break-words">{label}</span>
  {#if caption}
    <span class="max-w-[45%] min-w-0 text-right text-xs leading-5 break-words text-gray-800">
      {caption}
    </span>
  {/if}
  {#if shortcut}
    <span class="flex h-5 shrink-0 items-center"
      ><KeyboardShortcut keys={shortcut} size="small" /></span
    >
  {/if}
  <span class="flex h-5 shrink-0 items-center">
    <IconChevronRight class="h-4 w-4 text-gray-900" />
  </span>
</button>

{#if is_open}
  <!-- Inside the menu's own markup, so the dropdown counts a click in the sublist as inside it.
       Beside the menu it grows to show every row up to its room less placePanel's gutter on each
       side, scrolling only past that; in the menu's place it takes the menu's room. -->
  <div
    bind:this={panel}
    role="presentation"
    data-submenu-panel
    class={is_in_place
      ? "flex w-full flex-col"
      : "fixed z-50 flex w-max max-w-[min(20rem,calc(100vw-1rem))] min-w-56 flex-col overflow-y-auto rounded-md bg-background-100 p-2 shadow-lg ring-1 ring-gray-alpha-400"}
    style:left={is_in_place ? undefined : `${position.left}px`}
    style:top={is_in_place ? undefined : `${position.top}px`}
    style:max-height={is_in_place || !position.max_height ? undefined : `${position.max_height}px`}
    style:visibility={is_placed ? undefined : "hidden"}
    in:introducePanel
    onpointerenter={onpanelpointerenter}
    onpointerleave={onpanelpointerleave}
  >
    <Menu aria-label={label} onkeydown={onsublistkeydown}>
      {#if is_in_place}
        <button
          type="button"
          role="menuitem"
          tabindex="-1"
          data-submenu-back
          class="js-tg-nohide-dropdown tg-touch-row flex min-h-8 w-full shrink-0 items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-sm font-medium text-gray-1000 focus:outline-hidden"
          onclick={() => closeSubmenu(true)}
        >
          <IconChevronLeft class="h-4 w-4 text-gray-900" />
          {label}
        </button>
        <hr />
      {/if}
      {@render children()}
    </Menu>
  </div>
{/if}
