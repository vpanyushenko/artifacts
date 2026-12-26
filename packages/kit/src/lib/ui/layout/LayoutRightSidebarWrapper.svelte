<script lang="ts">
  import { onDestroy, onMount, tick, untrack } from "svelte";
  import type { Snippet } from "svelte";
  import { MediaQuery } from "svelte/reactivity";
  import { app } from "../../index.js";
  import { acquireBodyScrollLock } from "../../utils/body-scroll-lock.js";
  import { merge } from "../../utils/css.js";
  import { motionFade, motionFly, readMotionTiming } from "../../utils/motion.js";
  import { claimOverlayEscape, registerOverlay } from "../../utils/overlay-stack.js";
  import { setShortcutLayer } from "../shortcuts/shortcut-layer.js";
  import { getContext } from "./context.svelte.js";
  import type { LayoutContext } from "./context.svelte.js";
  import { isPanelMotionOn, slidePanelFromEdge } from "./motion.js";
  import { SIDEBAR_WIDTH_REM } from "./width.enums.js";

  type Props = {
    width?: "w-18" | "w-24" | "w-36" | "w-48" | "w-60" | "w-72" | "w-96" | "w-128";
    children?: Snippet;
    class?: string;
    showOnMount?: boolean;
    pushNav?: boolean;
    /**
     * Below the desktop breakpoint: "overlay" opens over the page at its width with a dimmed
     * backdrop, edge to edge under 640px; "sheet" takes the whole width of where it is placed, with
     * no backdrop, and stays open or closed across the breakpoint.
     */
    narrow?: "overlay" | "sheet";
    /**
     * Absolute in its positioned parent, which sits under the app's header, not fixed to the
     * window.
     */
    contained?: boolean;
    /**
     * The panel's accessible name, which makes it a named region. A narrow sheet with nothing
     * inside to take focus as it opens focuses the panel itself, so a screen reader says its name.
     */
    label?: string;
  };

  let {
    width = "w-96",
    children,
    class: classes = "",
    showOnMount = false,
    pushNav = false,
    narrow = "overlay",
    contained = false,
    label = undefined
  }: Props = $props();

  // Without LayoutRoot, the panel keeps its own width and reads the breakpoints from the window.
  const layout_context = getContext();
  const standalone_context: LayoutContext = $state({ just_mounted: false });
  const context = layout_context ?? standalone_context;
  const desktop_query = new MediaQuery("(min-width: 1024px)", true);
  const phone_query = new MediaQuery("(max-width: 639.98px)", false);
  const is_mobile = $derived(layout_context ? app.isMobile : !desktop_query.current);
  const is_phone = $derived(layout_context ? app.width === "sm" : phone_query.current);
  const overlay_owner = Symbol("layout-right-sidebar");

  $effect.pre(() => {
    context.right_sidebar_width = width || "w-96";
  });

  $effect.pre(() => {
    context.right_sidebar_pushes_nav = pushNav;
  });

  let is_wide = $derived(["w-96", "w-128"].includes(context.right_sidebar_width || "w-96"));
  let was_resized = $state(false);
  let sidebar_element: HTMLDivElement | undefined = $state();

  // Shortcuts and commands placed in the panel are its own: they act, and are listed by ⌘K, while it
  // is the layer on top, as a narrow sheet or overlay, and as the page's while it sits beside it.
  setShortcutLayer(() => sidebar_element);

  // Phone-sized viewports get the whole screen: edge to edge, over the nav bar, no chrome of our
  // own — vertical space is the scarcest thing on a phone. The gate is `app.width === "sm"` (< 640px),
  // the same one DrawerRoot uses to swap its max-w-capped panel for an edge-to-edge sheet, and
  // deliberately NOT `app.isMobile` (< 1024px): a tablet is wide enough for the token-width overlay
  // and a real, tappable backdrop, a phone is not. At w-96 the panel is a hard 384px
  // (--ui-scale-effective is pinned to 1 below md), which is 98% of a 390px viewport and wider than a
  // 360px one, leaving a backdrop too thin to hit.
  //
  // Consumers own the close affordance at this size — the backdrop is gone and there is no room to
  // spend on a kit-supplied header bar. Render your own close control in the panel content.
  let is_phone_sheet = $derived(narrow === "overlay" && is_mobile && is_phone);

  // The narrow sheet stays under the app's header, so the app's own toggle still closes it, and what
  // it covers is inert while it is open.
  let is_narrow_sheet = $derived(narrow === "sheet" && is_mobile);
  let is_sheet = $derived(is_phone_sheet || is_narrow_sheet);
  let is_shown = $derived(app.hasRightSidebar && app.showRightSidebar);
  // How the panel sits now, for tests and styles.
  let panel_mode = $derived.by(() => {
    if (is_sheet) return "sheet";
    if (is_mobile) return "overlay";

    return "beside";
  });

  // Tap-to-close target for the token-width overlay. A sheet covers it completely, so it is dropped.
  let has_backdrop = $derived(is_mobile && !is_sheet);

  let horizontal_classes = $derived(is_sheet ? "inset-x-0" : "right-0");
  let z_class = $derived(is_mobile && !is_narrow_sheet ? "z-40" : "z-30");
  let is_under_nav = $derived(
    !contained && context.has_nav_wrapper === true && (is_narrow_sheet || (!is_mobile && !pushNav))
  );

  $effect(() => {
    if (!is_mobile || !app.showRightSidebar) return;

    const release_overlay = registerOverlay(overlay_owner, {
      getElement: () => sidebar_element
    });

    // A contained panel covers only its parent; the page around it keeps scrolling.
    const release_scroll_lock = contained ? null : acquireBodyScrollLock();

    return () => {
      release_overlay();
      release_scroll_lock?.();
    };
  });

  // The narrow sheet takes focus as it opens, and what it covers (its parent's other children, the
  // app's header aside) is inert meanwhile. Its opener gets focus back when the panel closes or
  // leaves the page, in whatever mode it is by then, such as beside a page widened meanwhile.
  let sheet_opener: HTMLElement | null = null;

  $effect(() => {
    const element = sidebar_element;

    if (!is_narrow_sheet || !is_shown || !element) return;

    const covered = Array.from(element.parentElement?.children ?? []).filter(
      (child): child is HTMLElement =>
        child instanceof HTMLElement &&
        child !== element &&
        !child.inert &&
        !child.hasAttribute("data-tg-layout-nav")
    );

    for (const child of covered) child.inert = true;

    const stopFocusing = untrack(() => {
      const active = document.activeElement;

      // A page that doesn't have the keyboard, such as one in a frame, never takes it.
      if (!document.hasFocus() || (active instanceof Node && element.contains(active))) return;

      sheet_opener = active instanceof HTMLElement ? active : null;

      return focusSheet(element);
    });

    return () => {
      stopFocusing?.();

      for (const child of covered) child.inert = false;
    };
  });

  $effect(() => {
    const element = sidebar_element;

    if (!is_shown || !element) return;

    return () => {
      const opener = sheet_opener;

      if (!opener) return;

      // Read after the teardown, which sees state as it was before the change.
      tick().then(() => {
        if (app.showRightSidebar && element.isConnected) return;

        sheet_opener = null;

        const active = document.activeElement;
        const is_focus_left_behind =
          !active ||
          active === document.body ||
          (active instanceof Node && element.contains(active));

        if (is_focus_left_behind && opener.isConnected) opener.focus({ preventScroll: true });
      });
    };
  });

  // Whether the panel's first control took focus.
  function focusFirstControl(element: HTMLElement) {
    const first = element.querySelector<HTMLElement>(
      'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
    );

    first?.focus({ preventScroll: true });

    return first !== null && document.activeElement === first;
  }

  // Focuses the sheet a tick after it opens, once what it draws after measuring itself is there, and
  // unless the keys have moved on by then. With no control inside, the panel itself takes them, out
  // of the tab order, and hands them to the first control drawn while they are still on it, as when
  // its content was loading. Returns what stops it.
  function focusSheet(element: HTMLElement) {
    const focus_before = document.activeElement;
    const observer = new MutationObserver(handOver);
    let is_stopped = false;

    function handOver() {
      if (document.hasFocus()) focusFirstControl(element);
    }

    // The window losing the keyboard blurs the panel too, though the keys come back to it.
    function stopOnceMoved() {
      if (document.activeElement !== element) stop();
    }

    function stop() {
      is_stopped = true;
      observer.disconnect();
      element.removeEventListener("blur", stopOnceMoved);
      element.removeEventListener("focus", handOver);
    }

    tick().then(() => {
      const active = document.activeElement;

      if (is_stopped || (active && active !== focus_before && active !== document.body)) return;
      if (focusFirstControl(element)) return;

      element.tabIndex = -1;
      element.focus({ preventScroll: true });
      element.addEventListener("blur", stopOnceMoved);
      element.addEventListener("focus", handOver);
      observer.observe(element, { childList: true, subtree: true });
    });

    return stop;
  }

  onMount(() => {
    app.hasRightSidebar = true;
    app.showRightSidebar = showOnMount && !is_mobile ? true : false;
  });

  onDestroy(() => {
    app.hasRightSidebar = false;
    context.right_sidebar_pushes_nav = false;
  });

  // Beside a pushed nav the panel slides by exactly its width on the nav's timing, so the two edges
  // move as one. Under the nav, and as a mobile overlay or sheet, it keeps the fly-and-fade.
  function panelTransition(node: Element) {
    if (pushNav && !is_mobile) {
      const timing = readMotionTiming(node, { duration: "gentle" });
      const duration = isPanelMotionOn(context) ? timing.duration : 0;

      return slidePanelFromEdge(node, { edge: "right", duration, easing: timing.easing });
    }

    let x = 200;

    if (context?.just_mounted) x = 0;
    else if (is_sheet) x = node instanceof HTMLElement ? node.offsetWidth : 400;
    else if (is_wide) x = 400;

    return motionFly(node, { duration: context?.just_mounted ? "instant" : "gentle", x, y: 0 });
  }

  // Plain (non-reactive) so assigning it inside the effect below cannot retrigger that effect.
  let was_mobile: boolean | null = null;

  // React to CROSSING the mobile breakpoint, not to every resize event. The overlay is an overlay on
  // mobile and a pinned column on desktop, so it does have to close/reopen when the shell changes
  // mode — but running that on every resize tick closed an open panel whenever the viewport merely
  // changed size, including when a soft keyboard resized the layout viewport underneath it. Before
  // the page is drawn, so an open overlay closing never draws its backdrop for a frame. A sheet
  // stays as it is: narrowed it covers the page, widened it goes back beside it.
  $effect.pre(() => {
    const mobile = is_mobile;

    if (was_mobile === mobile) return;

    const previous = was_mobile;

    was_mobile = mobile;

    if (previous === null || untrack(() => narrow) === "sheet") return;

    if (mobile) app.showRightSidebar = false;
    else if (showOnMount) app.showRightSidebar = true;
  });

  function closeFromEscape(event: KeyboardEvent) {
    if (event.key !== "Escape" || !app.showRightSidebar || !is_mobile) return;
    if (!claimOverlayEscape(event, overlay_owner)) return;

    app.showRightSidebar = false;
  }

  // An overlay takes Escape first, from anything outside it, since what it covers can't use it. A
  // narrow sheet leaves the header above it live, so a control there that uses Escape (a search
  // clearing its text) has it first, and the sheet closes on the window's bubble, as it does for a
  // target inside it.
  function handleEscapeCapture(event: KeyboardEvent) {
    if (is_narrow_sheet) return;
    if (event.target instanceof Node && sidebar_element?.contains(event.target)) return;

    closeFromEscape(event);
  }
</script>

<svelte:window
  onkeydowncapture={handleEscapeCapture}
  onkeydown={closeFromEscape}
  onresize={() => {
    was_resized = true;

    setTimeout(async () => {
      was_resized = false;
    }, 500);
  }}
/>

{#if is_shown}
  {#if has_backdrop}
    <!-- BACKDROP that closes the sidebar on click -->
    <button
      type="button"
      id="js-tg-layout-right-sidebar-backdrop"
      aria-label="Close right sidebar"
      class={merge(
        contained ? "absolute" : "fixed",
        "inset-0 z-40 bg-black",
        was_resized ? "opacity-0" : "opacity-70"
      )}
      in:motionFade={{ duration: "gentle" }}
      onclick={() => {
        app.showRightSidebar = false;
      }}
    ></button>
  {/if}

  <div
    bind:this={sidebar_element}
    id="js-tg-layout-right-sidebar"
    role={label ? "region" : undefined}
    aria-label={label}
    data-tg-right-sidebar={panel_mode}
    transition:panelTransition
    style={is_sheet
      ? undefined
      : `width: calc(${SIDEBAR_WIDTH_REM[context.right_sidebar_width ?? "w-96"] ?? "24rem"} / var(--ui-scale-effective, 1))`}
    class:pt-16={is_under_nav}
    class={merge(
      "inset-y-0 flex flex-col bg-background-100 outline-hidden",
      contained ? "absolute" : "fixed",
      horizontal_classes,
      z_class,
      // A nested dialog must lift this stacking context above the fixed navigation.
      "has-[[aria-modal=true]]:z-40",
      is_sheet ? "" : "border-l border-gray-400",
      is_mobile ? "overflow-y-auto" : "overflow-y-scroll",
      classes
    )}
  >
    {@render children?.()}
  </div>
{/if}
