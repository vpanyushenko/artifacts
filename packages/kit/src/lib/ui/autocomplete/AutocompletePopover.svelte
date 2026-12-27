<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { merge } from "../../utils/css.js";
  import { motionFly } from "../../utils/motion.js";
  import { readRoomAround, watchWindowRoom } from "../../utils/window-room.js";
  import { getAutocompleteContext } from "./context.svelte.js";

  type Props = {
    horizontalAlign?: "left" | "right" | "auto";
    verticalAlign?: "top" | "bottom" | "auto";
    width?: string;
    children: Snippet;
    class?: string;
  } & Omit<HTMLAttributes<HTMLDivElement>, "children" | "class" | "role" | "tabindex">;

  let {
    horizontalAlign = "left",
    verticalAlign = "auto",
    width = undefined,
    children,
    class: classes = "",
    style: consumer_style = undefined,
    onfocusin: consumer_onfocusin,
    onmousedown: consumer_onmousedown,
    ...props
  }: Props = $props();

  const context = getAutocompleteContext();
  let open_below = $state(true);
  let fixed_style = $state("");
  let popover_element: HTMLDivElement | undefined;

  function getAnchorElement() {
    const editor = context.getEditorElement();

    return editor?.closest("[data-tg-autocomplete-root]") ?? editor;
  }

  function computePosition() {
    const anchor = getAnchorElement();

    if (!anchor) return;

    const rect = anchor.getBoundingClientRect();
    const gap = 8;
    const viewport_padding = 8;
    const room = readRoomAround(rect);
    const available_below = room.bottom - room.hang_below - gap - viewport_padding;
    const available_above = room.hang_above - room.top - gap - viewport_padding;

    if (verticalAlign === "top") open_below = false;
    else if (verticalAlign === "bottom") open_below = true;
    else open_below = available_below >= available_above;

    const available_height = Math.max(open_below ? available_below : available_above, 48);
    const vertical_style = open_below
      ? `top: ${room.hang_below + gap}px;`
      : `bottom: ${window.innerHeight - room.hang_above + gap}px;`;

    let align_right;

    if (horizontalAlign === "right") align_right = true;
    else if (horizontalAlign === "left") align_right = false;
    else align_right = window.innerWidth - rect.right < rect.left;

    // Given a width with too little room for it on its side, it slides inward, up to the padding.
    // With none it is as wide as its field, and stays on it.
    const set_width = width ? (popover_element?.offsetWidth ?? 0) : 0;
    const furthest = window.innerWidth - viewport_padding - set_width;
    const horizontal_style = align_right
      ? `right: ${Math.max(viewport_padding, Math.min(window.innerWidth - rect.right, furthest))}px;`
      : `left: ${Math.max(viewport_padding, Math.min(rect.left, furthest))}px;`;

    const width_style = width
      ? `width: ${width};`
      : `width: ${Math.min(rect.width, window.innerWidth - viewport_padding * 2)}px;`;

    fixed_style = `${vertical_style} ${horizontal_style} ${width_style} max-width: calc(100vw - ${
      viewport_padding * 2
    }px); max-height: ${Math.min(240, available_height)}px;`;
  }

  function connectPopover(node: HTMLDivElement) {
    popover_element = node;
    computePosition();

    const anchor = getAnchorElement();
    const resize_observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(computePosition);

    if (anchor) resize_observer?.observe(anchor);

    resize_observer?.observe(node);

    document.addEventListener("scroll", computePosition, true);
    window.addEventListener("resize", computePosition);

    const stop_watching = watchWindowRoom(computePosition);

    return () => {
      stop_watching();
      resize_observer?.disconnect();
      document.removeEventListener("scroll", computePosition, true);
      window.removeEventListener("resize", computePosition);
    };
  }

  function handleFocusin(event: FocusEvent & { currentTarget: EventTarget & HTMLDivElement }) {
    consumer_onfocusin?.(event);

    if (!event.defaultPrevented && context.isOpen()) context.focusEditor();
  }

  function handleMousedown(event: MouseEvent & { currentTarget: EventTarget & HTMLDivElement }) {
    consumer_onmousedown?.(event);

    if (event.defaultPrevented) return;
    if (event.button === 0) event.preventDefault();
  }
</script>

{#if context.isOpen()}
  <div
    {...props}
    {@attach connectPopover}
    class={merge(
      "fixed z-50 flex flex-col overflow-y-auto rounded-md bg-background-100 p-1 text-left shadow-lg ring-1 ring-gray-alpha-400 focus:outline-hidden",
      classes
    )}
    style={`${consumer_style ? `${consumer_style}; ` : ""}${fixed_style}`}
    role="presentation"
    tabindex="-1"
    data-tg-autocomplete-popover
    data-placement={open_below ? "bottom" : "top"}
    transition:motionFly={{ riseFrom: open_below ? "above" : "below" }}
    onfocusin={handleFocusin}
    onmousedown={handleMousedown}
  >
    {@render children()}
  </div>
{/if}
