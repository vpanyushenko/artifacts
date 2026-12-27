<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import type { Snippet } from "svelte";
  import { app } from "../../index.js";
  import { acquireBodyScrollLock } from "../../utils/body-scroll-lock.js";
  import { merge } from "../../utils/css.js";
  import { motionFade, motionFly, readMotionTiming } from "../../utils/motion.js";
  import { claimOverlayEscape, registerOverlay } from "../../utils/overlay-stack.js";
  import { setShortcutLayer } from "../shortcuts/shortcut-layer.js";
  import { addShortcutTarget } from "../shortcuts/shortcut-targets.js";
  import { getContext } from "./context.svelte.js";
  import { isPanelMotionOn, slidePanelFromEdge } from "./motion.js";
  import { SIDEBAR_WIDTH_REM } from "./width.enums.js";

  type Props = {
    width?: "w-18" | "w-24" | "w-36" | "w-48" | "w-60" | "w-72" | "w-96" | "w-128";
    children?: Snippet;
    class?: string;
    showOnMount?: boolean;
    pushNav?: boolean;
  };

  let {
    width = "w-72",
    children,
    class: classes = "",
    showOnMount = true,
    pushNav = false
  }: Props = $props();

  const context = getContext();
  const overlay_owner = Symbol("layout-sidebar");

  $effect.pre(() => {
    context.sidebar_width = width || "w-72";
  });

  $effect.pre(() => {
    context.sidebar_pushes_nav = pushNav;
  });

  let is_wide = $derived(["w-96", "w-128"].includes(context.sidebar_width ?? "w-72"));
  let was_resized = $state(false);
  let sidebar_element: HTMLDivElement | undefined = $state();

  // Shortcuts and commands placed in the panel are its own: they act, and are listed by ⌘K, while it
  // is the layer on top, as a narrow sheet or overlay, and as the page's while it sits beside it.
  setShortcutLayer(() => sidebar_element);

  onMount(() => {
    app.hasSidebar = true;
    app.showSidebar = showOnMount && !app.isMobile ? true : false;
  });

  onMount(() => addShortcutTarget("sidebar"));

  onDestroy(() => {
    app.hasSidebar = false;
    context.sidebar_pushes_nav = false;
  });

  // Beside a pushed nav the panel slides by exactly its width on the nav's timing, so the two edges
  // move as one. Under the nav, and as a mobile overlay, it keeps the fly-and-fade.
  function panelTransition(node: Element) {
    if (pushNav && !app.isMobile) {
      const timing = readMotionTiming(node, { duration: "gentle" });
      const duration = isPanelMotionOn(context) ? timing.duration : 0;

      return slidePanelFromEdge(node, { edge: "left", duration, easing: timing.easing });
    }

    let x = -200;

    if (context?.just_mounted) x = 0;
    else if (is_wide) x = -400;

    return motionFly(node, { duration: context?.just_mounted ? "instant" : "gentle", x, y: 0 });
  }

  // Plain (non-reactive) so assigning it inside the effect below cannot retrigger that effect.
  let was_mobile: boolean | null = null;

  // React to CROSSING the mobile breakpoint, as the right sidebar does, once `app.isMobile` follows
  // the new width (a resize handler runs before it does). Before the page is drawn, so a closing
  // sidebar never draws its backdrop for a frame.
  $effect.pre(() => {
    const mobile = app.isMobile;

    if (was_mobile === mobile) return;

    const previous = was_mobile;

    was_mobile = mobile;

    if (previous === null) return;

    if (mobile) app.showSidebar = false;
    else if (showOnMount) app.showSidebar = true;
  });

  $effect(() => {
    if (!app.isMobile || !app.showSidebar) return;

    const release_overlay = registerOverlay(overlay_owner, {
      getElement: () => sidebar_element
    });

    const release_scroll_lock = acquireBodyScrollLock();

    return () => {
      release_overlay();
      release_scroll_lock();
    };
  });

  function closeFromEscape(event: KeyboardEvent) {
    if (event.key !== "Escape" || !app.showSidebar || !app.isMobile) return;
    if (!claimOverlayEscape(event, overlay_owner)) return;

    app.showSidebar = false;
  }

  function handleEscapeCapture(event: KeyboardEvent) {
    if (event.target instanceof Node && sidebar_element?.contains(event.target)) {
      return;
    }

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

{#if app.hasSidebar && app.showSidebar}
  {#if app.isMobile}
    <!-- BACKDROP that closes the sidebar on click -->
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class={merge("fixed inset-0 z-40 bg-black", was_resized ? "opacity-0" : "opacity-70")}
      in:motionFade={{ duration: "gentle" }}
      onclick={() => {
        app.showSidebar = false;
      }}
    ></div>
  {/if}

  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    bind:this={sidebar_element}
    id="js-tg-layout-sidebar"
    transition:panelTransition
    style={`width: calc(${SIDEBAR_WIDTH_REM[context.sidebar_width ?? "w-72"] ?? "18rem"} / var(--ui-scale-effective, 1))`}
    class:pt-16={context.has_nav_wrapper === true && app.isMobile === false && !pushNav}
    class:z-30={app.isMobile === false}
    class:z-40={app.isMobile === true}
    class={merge("fixed inset-y-0 flex flex-col border-r border-gray-400", classes)}
  >
    {@render children?.()}
  </div>
{/if}
