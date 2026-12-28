<script module lang="ts">
  // Each menu's way in from a neighbour, so the arrow keys run on from one menu into the next in the
  // same dropdown. It answers whether the menu had an item to take focus.
  const MENU_ENTRIES = new WeakMap<Element, (edge: "first" | "last") => boolean>();
</script>

<script lang="ts">
  import { onMount, tick } from "svelte";
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { isComposingKey } from "../../utils/composing.js";
  import { merge } from "../../utils/css.js";
  import { hideDropdown } from "../../utils/hooks.js";
  import { countFocusAsKeyMoved } from "../shortcuts/focus-keys.js";
  import { isShortcutPress, isTextInputTarget } from "../shortcuts/shortcuts.svelte.js";
  import { getPopoverContext, initMenuContext } from "./context.svelte.js";
  import type { MenuSubmenuHandle } from "./context.svelte.js";
  import { isLetOff } from "./let-off.js";
  import { AIM_TREMBLE_PX, isAimingAt, isInBox, readAimBridge } from "./menu-aim.js";
  import type { AimPoint } from "./menu-aim.js";

  const popover_context = getPopoverContext();

  // A MenuSubmenu open in the menu's place (on a phone) is all the menu shows.
  let is_submenu_in_place = $state(false);

  // The menu's one open sublist: opening another closes it, and while it shows under the pointer the
  // keys answer to it (see handleKeydown).
  let open_submenu: MenuSubmenuHandle | null = null;

  // The pointer on its way to the open sublist (menu-aim.js), from its last point: the rows it
  // crosses stay unlit and open nothing, and the sublist stays, however long the pointer pauses.
  // A move out of the triangle hands the pointer back to the rows.
  let aim: { apex: AimPoint; panel: HTMLElement } | null = null;

  function readMenuBox() {
    const surface = menu_element?.closest("[data-submenu-panel], [data-tg-popover-surface]");

    return (surface ?? menu_element)?.getBoundingClientRect();
  }

  function readAimAt(point: AimPoint) {
    if (!aim) return false;

    const menu = readMenuBox();

    if (!menu) return false;

    return isAimingAt({ point, apex: aim.apex, menu, sublist: aim.panel.getBoundingClientRect() });
  }

  // Every move while aiming, ahead of the rows' own handlers: on the way it becomes the next apex;
  // into the sublist or off the way, the aim ends and the move is the rows' as any other.
  function followAim(event: PointerEvent) {
    if (!aim) return;

    const point = { x: event.clientX, y: event.clientY };

    if (isInBox(point, aim.panel.getBoundingClientRect()) || !readAimAt(point)) {
      endAim();
      return;
    }

    if (Math.hypot(point.x - aim.apex.x, point.y - aim.apex.y) >= AIM_TREMBLE_PX) aim.apex = point;
  }

  function startAim({ from, to, panel }: { from: AimPoint; to: AimPoint; panel: HTMLElement }) {
    if (!aim) window.addEventListener("pointermove", followAim, { capture: true });

    aim = { apex: from, panel };

    // The move that left the row, judged from the row: one jump straight onto the next row is no aim.
    followAim(new PointerEvent("pointermove", { clientX: to.x, clientY: to.y }));
  }

  // The gap between the menu and its sublist belongs to the sublist, however the pointer got there.
  function isInGap(point: AimPoint, panel: HTMLElement) {
    const menu = readMenuBox();

    return Boolean(menu && isInBox(point, readAimBridge(menu, panel.getBoundingClientRect())));
  }

  function endAim() {
    if (!aim) return;

    window.removeEventListener("pointermove", followAim, { capture: true });
    aim = null;
  }

  $effect(() => endAim);

  initMenuContext({
    setSubmenuInPlace: (value: boolean) => (is_submenu_in_place = value),
    claimSubmenu: (submenu: MenuSubmenuHandle) => {
      if (open_submenu && open_submenu !== submenu) open_submenu.close();

      open_submenu = submenu;

      return () => {
        if (open_submenu !== submenu) return;

        open_submenu = null;
        endAim();
      };
    },
    hasOpenSubmenu: () => open_submenu !== null,
    startAim,
    isInGap,
    isAiming: () => aim !== null,
    isAimingAt: readAimAt
  });

  type MenuControl = HTMLButtonElement | HTMLAnchorElement;

  // A MenuSwitch is a `menuitemcheckbox`: arrows reach it, and a click flips it without closing. A
  // MenuItem with isPicked is a `menuitemradio`: arrows reach it, and a click picks it and closes. A
  // MenuStepper is a `menuitem` that takes its own clicks (preventDefault), so it never closes.
  const MENU_ITEM_SELECTOR = '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]';
  const CLOSING_ITEM_SELECTOR = '[role="menuitem"], [role="menuitemradio"]';
  const PICKED_ITEM_SELECTOR = '[role="menuitemradio"][aria-checked="true"]';
  type VisualOwner = "none" | "pointer" | "keyboard";

  type Props = {
    children: Snippet;
    class?: string;
  } & Omit<HTMLAttributes<HTMLDivElement>, "children" | "class" | "role">;

  let {
    children,
    class: classes = "",
    onclick: consumer_onclick,
    onkeydown: consumer_onkeydown,
    onfocusin: consumer_onfocusin,
    onfocusout: consumer_onfocusout,
    ...props
  }: Props = $props();

  let menu_element: HTMLDivElement | undefined;
  let visual_owner: VisualOwner = $state("none");
  let keyboard_index: number | null = $state(null);
  let last_pointer_index: number | null = $state(null);
  // One highlight for the menu, gliding to the item under the pointer or the keys; no item draws
  // its own.
  let highlighted_control: MenuControl | null = $state(null);
  let highlight_box = $state({ top: 0, height: 0 });
  // Off for a highlight that was hidden, so it appears where it lands rather than sliding there.
  let is_highlight_sliding = $state(false);
  // In a dropdown of several menus (sections), the highlight pops out of one section and into the
  // next instead of fading.
  let is_section = $state(false);
  let is_highlight_visible = $derived(visual_owner !== "none" && highlighted_control !== null);
  // The one item in the Tab order, so Tab and Shift-Tab move between a popover's menus and its other
  // controls: the item focused last, else the pick, else the first.
  let tab_stop: MenuControl | null = null;
  let is_tab_stop_queued = false;
  // The row with focus and its place among the rows, so focus that leaves the page with its row (a
  // Pin row swapped for Unpin while the menu stays open) goes on to the row now in its place, rather
  // than to the page, where the arrows no longer reach the menu.
  let focused_row: { control: MenuControl; index: number } | null = null;

  function getControls(): MenuControl[] {
    if (!menu_element) return [];

    return Array.from(menu_element.querySelectorAll(MENU_ITEM_SELECTOR)).filter(
      (control): control is MenuControl => {
        if (!(control instanceof HTMLButtonElement || control instanceof HTMLAnchorElement)) {
          return false;
        }

        if (control.closest('[role="menu"]') !== menu_element) return false;
        if (control.matches(":disabled")) return false;
        if (control.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
        if (control.getClientRects().length === 0) return false;

        // An item disabled with aria-disabled stays reachable by the keys, as WAI-ARIA's menu has
        // it: shown as focused, never activated.
        return getComputedStyle(control).visibility !== "hidden";
      }
    );
  }

  // The nearest ancestor that scrolls: the popover, or a sublist's panel beside it. A sublist shown
  // in the menu's place sits in a panel that does not scroll, inside the popover that does.
  function findScrollport() {
    for (let node = menu_element?.parentElement; node; node = node.parentElement) {
      const overflow_y = getComputedStyle(node).overflowY;

      if (
        (overflow_y === "auto" || overflow_y === "scroll") &&
        node.scrollHeight > node.clientHeight
      ) {
        return node;
      }
    }

    return null;
  }

  function scrollControlIntoView(control: MenuControl) {
    const scrollport = findScrollport();

    if (!scrollport) return;

    const scrollport_rect = scrollport.getBoundingClientRect();
    const control_rect = control.getBoundingClientRect();
    const styles = getComputedStyle(scrollport);
    const top = scrollport_rect.top + Number.parseFloat(styles.paddingTop || "0");
    const bottom = scrollport_rect.bottom - Number.parseFloat(styles.paddingBottom || "0");

    if (control_rect.top < top) {
      scrollport.scrollTop -= top - control_rect.top;
    } else if (control_rect.bottom > bottom) {
      scrollport.scrollTop += control_rect.bottom - bottom;
    }
  }

  // Offsets rather than client rects, so the UI scale's zoom and the popover's grow do not skew the
  // box. Called before the visual owner changes, so it slides only from a highlight already shown.
  function highlightControl(control: MenuControl | null) {
    // Settled while hidden, so a highlight popping in starts from its smaller size.
    if (!control) is_section = findSurfaceMenus().length > 1;

    if (!control) {
      highlighted_control = null;
      is_highlight_sliding = false;
      return;
    }

    let top = 0;

    for (
      let node: Element | null = control;
      node instanceof HTMLElement && node !== menu_element;
      node = node.offsetParent
    ) {
      top += node.offsetTop;
    }

    is_highlight_sliding = is_highlight_visible;
    highlight_box = { top, height: control.offsetHeight };
    highlighted_control = control;
  }

  // Where the keys start: the pick, else the first item.
  function findStartIndex(controls: MenuControl[]) {
    return Math.max(
      controls.findIndex((control) => control.matches(PICKED_ITEM_SELECTOR)),
      0
    );
  }

  function setTabStop(control: MenuControl | null) {
    if (tab_stop && tab_stop !== control) tab_stop.tabIndex = -1;
    if (control) control.tabIndex = 0;

    tab_stop = control;
  }

  // Rows come and go with the app's list; the stop stays on its row while that row is still reachable.
  // Focus that went with its row, the menu still open, goes on to the row now in its place.
  function refreshTabStop() {
    is_tab_stop_queued = false;

    const controls = getControls();
    const lost_row = focused_row && !focused_row.control.isConnected ? focused_row : null;
    const focused = document.activeElement;

    if (lost_row) focused_row = null;

    if (
      lost_row &&
      controls.length > 0 &&
      (!focused || focused === document.body) &&
      popover_context?.isActive() !== false
    ) {
      focusControlAt(controls, Math.min(lost_row.index, controls.length - 1));
      return;
    }

    if (tab_stop && controls.includes(tab_stop)) return;

    setTabStop(controls[findStartIndex(controls)] ?? null);
  }

  function queueTabStopRefresh() {
    if (is_tab_stop_queued) return;

    is_tab_stop_queued = true;
    queueMicrotask(refreshTabStop);
  }

  function focusStartControl(controls: MenuControl[]) {
    focusControlAt(controls, findStartIndex(controls));
  }

  /**
   * Moves focus into the menu from outside it, at the given item, else at its pick, else at its
   * first, with the keys' highlight on it, as when the menu was opened from the keyboard.
   */
  export function focusItem(item?: HTMLElement) {
    const controls = getControls();
    const index = item ? controls.findIndex((control) => control === item) : -1;

    focusControlAt(controls, index >= 0 ? index : findStartIndex(controls));
  }

  function enterAtEdge(edge: "first" | "last") {
    const controls = getControls();

    if (controls.length === 0) return false;

    focusControlAt(controls, edge === "first" ? 0 : controls.length - 1);

    return true;
  }

  // Past this menu's last item ↓ goes on into the next menu on the same surface (the dropdown, or a
  // sublist's panel), and past its first ↑ into the one before; a menu with nothing to reach is
  // passed over. A sublist's own menu sits on its panel, so it is never a neighbour.
  function findSurfaceMenus() {
    const surface = menu_element?.closest("[data-submenu-panel], [data-tg-popover-surface]");

    if (!surface) return [];

    return Array.from(surface.querySelectorAll('[role="menu"]')).filter(
      (menu) =>
        menu.closest("[data-submenu-panel], [data-tg-popover-surface]") === surface &&
        MENU_ENTRIES.has(menu)
    );
  }

  function enterNeighbourMenu(offset: 1 | -1) {
    if (!menu_element) return false;

    const menus = findSurfaceMenus();
    const index = menus.indexOf(menu_element);

    for (let step = 1; step < menus.length; step++) {
      const menu = menus[(((index + offset * step) % menus.length) + menus.length) % menus.length];

      if (MENU_ENTRIES.get(menu)?.(offset === 1 ? "first" : "last")) return true;
    }

    return false;
  }

  // A key a row shows works while the menu is open: it picks the item, or opens the row's sublist.
  function activateShortcut(event: KeyboardEvent, controls: MenuControl[]) {
    if (isTextInputTarget(event)) return false;

    const index = controls.findIndex((control) => {
      const keys = control.dataset.shortcut;

      return keys ? isShortcutPress(event, keys) : false;
    });

    if (index < 0) return false;

    const control = controls[index];

    event.preventDefault();
    event.stopPropagation();

    // The key of the row whose sublist the key was pressed in: it is open already.
    if (control.getAttribute("aria-expanded") === "true" && control !== event.target) return true;

    focusControlAt(controls, index);

    if (control.getAttribute("aria-disabled") !== "true") control.click();

    return true;
  }

  function handleFocusIn(event: FocusEvent & { currentTarget: EventTarget & HTMLDivElement }) {
    consumer_onfocusin?.(event);

    const control =
      event.target instanceof Element ? event.target.closest(MENU_ITEM_SELECTOR) : null;

    if (!control || control.closest('[role="menu"]') !== menu_element) return;
    if (!(control instanceof HTMLButtonElement || control instanceof HTMLAnchorElement)) return;

    setTabStop(control);

    const index = getControls().indexOf(control);

    focused_row = index >= 0 ? { control, index } : null;

    // Tab or Shift-Tab arriving at a row brings the keys' highlight with it, as the arrows do; a row
    // draws no focus ring of its own.
    if (highlighted_control === control || !control.matches(":focus-visible")) return;
    if (index < 0) return;

    highlightControl(control);
    visual_owner = "keyboard";
    keyboard_index = index;
  }

  // Whether the element sits in one of this menu's own sublists, at any depth: every menu between
  // it and this one is a sublist's, held straight in its panel, so a menu of its own that only
  // happens to sit inside one stops the walk.
  function isInOwnSublist(element: Element) {
    let menu = element.closest('[role="menu"]');

    while (menu && menu !== menu_element) {
      const panel = menu.parentElement;

      if (!panel?.matches("[data-submenu-panel]")) return false;

      menu = panel.parentElement?.closest('[role="menu"]') ?? null;
    }

    return menu === menu_element;
  }

  // Tab took focus out of the menu: the keys' highlight goes with it.
  function handleFocusOut(event: FocusEvent & { currentTarget: EventTarget & HTMLDivElement }) {
    consumer_onfocusout?.(event);

    // Moved on to something else; a row taken out of the page moves focus nowhere.
    if (event.relatedTarget instanceof Element) focused_row = null;
    if (visual_owner !== "keyboard") return;
    if (event.relatedTarget instanceof Node && menu_element?.contains(event.relatedTarget)) return;

    highlightControl(null);
    visual_owner = "none";
  }

  function focusControlAt(controls: MenuControl[], index: number) {
    const control = controls[index];

    if (!control) return;

    highlightControl(control);
    visual_owner = "keyboard";
    keyboard_index = index;
    control.focus({ preventScroll: true });
    scrollControlIntoView(control);
  }

  function closeMenu(reason: "picked" | "escape") {
    if (popover_context) {
      popover_context.close(reason);
      return;
    }

    const wrapper = menu_element?.closest(".tg-dropdown-wrapper");

    if (wrapper?.id) hideDropdown(wrapper.id);
  }

  function handleClick(event: MouseEvent & { currentTarget: EventTarget & HTMLDivElement }) {
    consumer_onclick?.(event);

    if (event.defaultPrevented) return;

    const target =
      event.target instanceof Element ? event.target.closest(CLOSING_ITEM_SELECTOR) : null;

    if (!target || !menu_element?.contains(target)) return;
    if (target.closest('[role="menu"]') !== menu_element) return;
    if (target.matches(":disabled")) return;
    if (target.getAttribute("aria-disabled") === "true") return;
    if (isLetOff(target, menu_element.closest("[data-tg-popover-surface]"))) return;

    closeMenu("picked");
  }

  function handlePointerMove(
    event: PointerEvent & { currentTarget: EventTarget & HTMLDivElement }
  ) {
    if (popover_context?.isActive() === false) return;
    // On its way to the open sublist, the pointer lights nothing it crosses.
    if (aim) return;

    const target =
      event.target instanceof Element ? event.target.closest(MENU_ITEM_SELECTOR) : null;

    if (!target || target.closest('[role="menu"]') !== menu_element) return;

    const controls = getControls();
    const pointer_index = controls.findIndex((control) => control === target);
    const pointed = controls[pointer_index];

    // A disabled item takes no highlight from the pointer; the keys still reach it.
    highlightControl(pointed && pointed.getAttribute("aria-disabled") !== "true" ? pointed : null);
    visual_owner = "pointer";

    if (popover_context?.getOpenSource() !== "hover") {
      menu_element?.focus({ preventScroll: true });
    }

    if (pointer_index < 0) return;

    last_pointer_index = pointer_index;
  }

  function handlePointerLeave() {
    highlightControl(null);
    visual_owner = "none";
  }

  function handleKeydown(event: KeyboardEvent & { currentTarget: EventTarget & HTMLDivElement }) {
    consumer_onkeydown?.(event);

    // In a field in the menu, before its own keys and shortcuts.
    if (isComposingKey(event)) return;

    if (event.defaultPrevented) {
      // Escape also has a window-level Popover fallback. A child or consumer that cancels
      // Escape owns that interaction, so keep it from reaching the fallback close handler.
      if (event.key === "Escape") event.stopPropagation();

      return;
    }

    if (!(event.target instanceof Element)) return;

    // A key pressed in an open sublist that none of its rows shows comes up to this menu, whose row
    // may show it: in Move to project, P still opens Set priority.
    if (event.target.closest('[role="menu"]') !== menu_element) {
      if (isInOwnSublist(event.target)) activateShortcut(event, getControls());

      return;
    }

    // While a sublist opened under the pointer shows and focus is still here, the keys answer to it:
    // ← and Escape close it back to its row, → and Enter go into it, and the moving keys close it and
    // move on from its row.
    if (open_submenu?.isHoverOpened() && !open_submenu.contains(event.target)) {
      if (event.key === "ArrowLeft" || event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        open_submenu.closeToRow();
        return;
      }

      if (event.key === "ArrowRight" || event.key === "Enter") {
        event.preventDefault();
        open_submenu.enter();
        return;
      }

      if (["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) open_submenu.close();
    }

    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeMenu("escape");
      return;
    }

    const controls = getControls();

    if (controls.length === 0) return;
    if (activateShortcut(event, controls)) return;

    const current_index = controls.findIndex((control) => control === document.activeElement);
    const current_control = controls[current_index];

    if (event.key === " " && current_control instanceof HTMLAnchorElement) {
      event.preventDefault();
      current_control.click();
      return;
    }

    if (event.key === "Home") {
      event.preventDefault();
      focusControlAt(controls, 0);
      return;
    }

    if (event.key === "End") {
      event.preventDefault();
      focusControlAt(controls, controls.length - 1);
      return;
    }

    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;

    event.preventDefault();

    let resumed_index = keyboard_index;

    if (visual_owner !== "keyboard" && last_pointer_index !== null) {
      resumed_index = last_pointer_index;
    } else if (current_index >= 0) {
      resumed_index = current_index;
    }

    if (resumed_index === null || resumed_index < 0) {
      focusStartControl(controls);
      return;
    }

    const offset = event.key === "ArrowDown" ? 1 : -1;
    const next_index = resumed_index + offset;

    if ((next_index < 0 || next_index >= controls.length) && enterNeighbourMenu(offset)) return;

    focusControlAt(controls, (next_index + controls.length) % controls.length);
  }

  let focus_request = 0;

  $effect(() => {
    const is_active = popover_context?.isActive() ?? true;
    const source = popover_context?.getOpenSource() ?? "keyboard";
    const request = ++focus_request;

    if (!is_active) return;

    visual_owner = source === "keyboard" ? "keyboard" : "none";
    keyboard_index = null;
    last_pointer_index = null;

    tick().then(() => {
      if (request !== focus_request || popover_context?.isActive() === false) return;

      // A sublist's rows only become reachable once it shows, so its Tab stop is settled now.
      refreshTabStop();

      // Focus already inside the popover is never reseeded; the open-source flip on the first
      // keystroke re-runs this effect and would otherwise clobber a roving position. A submenu's
      // panel is its own popover, so its menu takes focus from the row that opened it.
      const popover = menu_element?.closest("[data-submenu-panel], .js-tg-popover");

      if (popover?.contains(document.activeElement)) return;

      const controls = getControls();

      // The key that opened the menu moved focus into it, as an arrow key would: the first item shows
      // its tooltip, so a lone disabled item says why.
      if (source === "keyboard" && popover_context) {
        countFocusAsKeyMoved(() => focusStartControl(controls));
      } else if (source === "keyboard") {
        focusStartControl(controls);
      } else if (source === "pointer") {
        menu_element?.focus({ preventScroll: true });
      }
    });
  });

  onMount(() => {
    refreshTabStop();

    if (menu_element) MENU_ENTRIES.set(menu_element, enterAtEdge);

    // Once the menus beside it have mounted too.
    queueMicrotask(() => (is_section = findSurfaceMenus().length > 1));

    const rows_observer = new MutationObserver(queueTabStopRefresh);

    if (menu_element) rows_observer.observe(menu_element, { childList: true, subtree: true });

    return () => {
      rows_observer.disconnect();

      if (menu_element) MENU_ENTRIES.delete(menu_element);
    };
  });
</script>

<!-- Its rows, and anything wrapping one (a row with a caption under it), span the menu as its
highlight does, so a stepper or a shortcut keeps to the right edge. -->
<div
  bind:this={menu_element}
  class={[
    "tg-menu",
    merge(
      "relative isolate flex w-full shrink-0 flex-col items-stretch justify-start gap-2 self-start outline-hidden",
      classes
    )
  ]}
  {...props}
  role="menu"
  aria-orientation="vertical"
  tabindex="-1"
  data-visual-owner={visual_owner}
  data-submenu-in-place={is_submenu_in_place ? "" : undefined}
  onkeydown={handleKeydown}
  onclick={handleClick}
  onpointermove={handlePointerMove}
  onpointerleave={handlePointerLeave}
  onfocusin={handleFocusIn}
  onfocusout={handleFocusOut}
>
  <div
    aria-hidden="true"
    data-tg-menu-highlight
    data-hidden={is_highlight_visible ? undefined : ""}
    class={[
      "pointer-events-none absolute inset-x-0 top-0 -z-10 rounded-md bg-hover transition-opacity duration-[var(--motion-duration-quick)] ease-[var(--motion-ease-out)]",
      {
        "opacity-0": !is_highlight_visible,
        "is-sliding": is_highlight_sliding,
        "section-pop": is_section
      }
    ]}
    style:transform="translateY({highlight_box.top}px)"
    style:height="{highlight_box.height}px"
  ></div>
  {@render children()}
</div>

<style>
  .tg-menu:focus {
    outline: none;
    box-shadow: none;
  }

  .tg-menu :global([role="menuitem"]),
  .tg-menu :global([role="menuitemcheckbox"]),
  .tg-menu :global([role="menuitemradio"]) {
    width: 100%;
  }

  .tg-menu[data-visual-owner="keyboard"] :global([role="menuitem"]:focus),
  .tg-menu[data-visual-owner="keyboard"] :global([role="menuitemcheckbox"]:focus),
  .tg-menu[data-visual-owner="keyboard"] :global([role="menuitemradio"]:focus) {
    box-shadow: none;
  }

  .tg-menu :global([role="menuitem"]:focus),
  .tg-menu :global([role="menuitemcheckbox"]:focus),
  .tg-menu :global([role="menuitemradio"]:focus) {
    outline: none;
  }

  /* The menu's highlight shows where the pointer or the keys are, so an item paints none itself. */
  .tg-menu :global([role="menuitem"]:is(:hover, :focus)),
  .tg-menu :global([role="menuitemcheckbox"]:is(:hover, :focus)),
  .tg-menu :global([role="menuitemradio"]:is(:hover, :focus)) {
    background-color: transparent;
  }

  /* The pick keeps a gray about twice the hover's strength, under the pointer and the keys too, so
     the pick and the moving highlight never read alike. */
  .tg-menu :global([role="menuitemradio"][aria-checked="true"]),
  .tg-menu :global([role="menuitemradio"][aria-checked="true"]:is(:hover, :focus)) {
    background-color: var(--gray-alpha-300);
  }

  /* The glide, on the snappy curve, lands at once under reduced motion. */
  .is-sliding {
    transition-property: opacity, transform, height;
    transition-duration:
      var(--motion-duration-quick), var(--motion-glide-duration), var(--motion-glide-duration);
    transition-timing-function:
      var(--motion-ease-out), var(--motion-spring-snappy), var(--motion-spring-snappy);
  }

  /* Between sections it pops: in from a little smaller on the snappy spring, out quickly to the same
     size. Both land at once under reduced motion. */
  .section-pop {
    transition-property: opacity, scale;
    transition-duration: var(--motion-duration-quick), var(--motion-glide-duration);
    transition-timing-function: var(--motion-ease-out), var(--motion-spring-snappy);
  }

  .section-pop.is-sliding {
    transition-property: opacity, transform, height, scale;
    transition-duration:
      var(--motion-duration-quick), var(--motion-glide-duration), var(--motion-glide-duration),
      var(--motion-glide-duration);
    transition-timing-function:
      var(--motion-ease-out), var(--motion-spring-snappy), var(--motion-spring-snappy),
      var(--motion-spring-snappy);
  }

  .section-pop[data-hidden] {
    scale: 0.92;
    transition-duration: var(--motion-duration-quick), var(--motion-duration-quick);
    transition-timing-function: var(--motion-ease-out), var(--motion-ease-out);
  }

  /* Under reduced motion only the fade is left. */
  @media (prefers-reduced-motion: reduce) {
    .section-pop[data-hidden] {
      scale: none;
    }
  }

  .tg-menu[data-submenu-in-place] > :global(:not([data-submenu-panel])) {
    display: none;
  }

  .tg-menu :global(hr) {
    width: 100%;
    margin: 0.25rem 0;
    border: 0;
    border-top: 1px solid var(--gray-alpha-400);
  }
</style>
