<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { app, Button, toggleRightSidebar, toggleSidebar } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { getContext } from "./context.svelte.js";
  import { isPanelMotionOn, PANEL_MOTION_TRANSITION } from "./motion.js";

  type ButtonProps = ComponentProps<typeof Button>;

  /**
   * Opens and closes a layout panel. It follows the panel's shared open state, so its arrow turns
   * however the panel was opened or closed: this button, a shortcut, or the mobile backdrop.
   */
  type Props = {
    side?: "left" | "right";
    theme?: "solid" | "ghost" | "outline" | "error";
  } & Omit<
    ButtonProps,
    | "label"
    | "icon"
    | "iconUrl"
    | "iconClass"
    | "align"
    | "children"
    | "href"
    | "hrefNewPage"
    | "form"
    | "type"
    | "onclick"
    | "isLoading"
    | "percent"
    | "shortcut"
    | "shortcutDisplay"
    | "shortcutDescription"
    | "shortcutGroup"
    | "autoRegister"
    | "theme"
  >;

  let {
    side = "left",
    theme = "outline",
    ariaLabel = undefined,
    class: classes = "",
    ...buttonProps
  }: Props = $props();

  const context = getContext();

  let is_open = $derived(side === "left" ? app.showSidebar : app.showRightSidebar);
  // The wrappers unmount a closed panel, so the reference only points at it while it exists.
  let panel_id = $derived(side === "left" ? "js-tg-layout-sidebar" : "js-tg-layout-right-sidebar");
  let arrow_transition = $derived(
    isPanelMotionOn(context) ? `transform ${PANEL_MOTION_TRANSITION}` : "none"
  );

  function togglePanel() {
    if (side === "left") toggleSidebar();
    else toggleRightSidebar();
  }
</script>

<!-- It sits in the layout's chrome, so it presses as before without growing under the pointer. -->
<Button
  {...buttonProps}
  {theme}
  class={merge("[--tg-hover-scale:1] [--tg-press-scale:0.96]", classes)}
  ariaLabel={ariaLabel ?? (side === "left" ? "Sidebar" : "Right sidebar")}
  aria-expanded={is_open}
  aria-controls={is_open ? panel_id : undefined}
  onclick={togglePanel}
>
  <!-- Lucide's panel geometry, drawn here so the arrow can turn while the box and divider stay
       still. The right side is the left icon mirrored. -->
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    class={merge("h-4 w-4 shrink-0", side === "right" ? "-scale-x-100" : "")}
  >
    <rect width="18" height="18" x="3" y="3" rx="2" />
    <path d="M15 3v18" />
    <!-- The origin is the arrow's own center in viewBox units, so it turns in place. Pointing left,
         it also steps one unit left, to where Lucide's panel-right-open draws it. -->
    <path
      d="m8 9 3 3-3 3"
      style:transform-origin="9.5px 12px"
      style:transform={is_open ? "translateX(-1px) rotate(180deg)" : "translateX(0px) rotate(0deg)"}
      style:transition={arrow_transition}
    />
  </svg>
</Button>
