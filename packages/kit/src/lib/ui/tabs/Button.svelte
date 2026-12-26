<script lang="ts">
  import type { Component, Snippet } from "svelte";
  import type { HTMLButtonAttributes } from "svelte/elements";
  import { app } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { TAB_INDICATOR_STYLES } from "./config.js";
  import { getContext } from "./context.svelte.js";

  type Props = {
    id: string;
    useIdAsLabel?: boolean;
    /**
     * An icon before the label, in the tab's own text color: 16px beside its 14px text, the size a
     * Kit button draws one, and 14px in a small bar.
     */
    icon?: Component<{ class?: string }>;
    /** An image before the label in place of an icon, such as a project's logo or a favicon. */
    iconUrl?: string;
    children?: Snippet;
    class?: string;
  } & HTMLButtonAttributes;

  let {
    id,
    useIdAsLabel = true,
    icon = undefined,
    iconUrl = undefined,
    children,
    class: classes = "",
    ...props
  }: Props = $props();

  const context = getContext();
  if (!context) throw new Error("TabsButton must be used within TabsWrapper");

  let has_icon = $derived(Boolean(icon || iconUrl));
  // A small bar's selected box is 16px tall, so its icons are 14px and keep clear of its edges.
  let icon_size_class = $derived(context.size === "small" ? "h-3.5 w-3.5" : "h-4 w-4");

  const THEMES_STYLES = {
    segments: "relative py-2 flex-1 px-2 h-full",
    // The inset overlay keeps the hover pill inside the horizontally scrolling track. Keyboard focus
    // draws no ring on a tab: the arrows select as they move, so the selected tab's mark is where
    // focus is, as a menu's highlight is.
    tabs: "relative flex-none px-6 before:absolute before:inset-x-0 before:inset-y-1 before:-z-10 before:rounded-md before:transition-colors before:duration-[var(--motion-duration-quick)] before:ease-[var(--motion-ease-out)] before:content-[''] hover:before:bg-hover hover:before:duration-0"
  };

  const SIZE_STYLES = {
    small: "rounded-xs",
    medium: "rounded-xs",
    large: "rounded-md"
  };

  // A small underline tab is compact: 12px a side, and a hover box a small control's height (24px).
  let compact_tab_class = $derived(
    context.theme === "tabs" && context.size === "small" ? "px-3 before:inset-y-1.5" : ""
  );

  let is_indicated = $derived(
    context.has_indicator && context.active_tab_id === id && !context.is_gliding
  );

  // Phone-width segmented tracks divide their width evenly between buttons.
  let is_full_width_segment = $derived(context.theme !== "tabs" && app.width === "sm");
  let segment_rounding_class = $derived.by(() => {
    let rounding_class = "";

    if (context.theme !== "tabs" && context.size === "large") rounding_class = "rounded-md";
    else if (context.theme !== "tabs") rounding_class = "rounded-sm";

    return rounding_class;
  });
</script>

<button
  {id}
  class={merge(
    SIZE_STYLES[context.size || "large"],
    THEMES_STYLES[context.theme || "segments"],
    compact_tab_class,
    "z-[1] flex items-center justify-center gap-1.5 py-2 text-sm font-medium whitespace-nowrap transition-colors duration-[var(--motion-duration-gentle)] ease-[var(--motion-ease-out)] focus-visible:outline-hidden",
    segment_rounding_class,
    context.theme === "tabs" && context.loading && context.active_tab_id === id
      ? "animate-pulse before:bg-gray-200"
      : "",
    // The tablist's own cursor shows through, and a tab neither hovers nor takes a press.
    context.is_disabled ? "pointer-events-none" : "",
    classes,
    // The phone rule must override a consumer's desktop flex class.
    is_full_width_segment ? "flex-1" : ""
  )}
  role="tab"
  aria-selected={context.active_tab_id === id}
  aria-disabled={context.is_disabled ? "true" : undefined}
  tabindex={context.active_tab_id === id ? 0 : -1}
  type="button"
  class:text-gray-1000={context.active_tab_id === id}
  class:text-gray-900={context.active_tab_id !== id}
  {...props}
  onclick={(event) => {
    // Enter or Space on a disabled tab still clicks it.
    if (context.is_disabled) return;

    context.active_tab_id = id;

    if (props.onclick) {
      props.onclick(event);
    }
  }}
>
  {#if is_indicated}
    <!-- The selected tab's mark at rest, laid out with the tab itself: placing it measures
         nothing. TabsActive glides a mark of its own between tabs as the selection changes. -->
    <span
      aria-hidden="true"
      class={merge(
        "pointer-events-none absolute inset-0 -z-10",
        context.theme === "tabs" ? "" : segment_rounding_class,
        TAB_INDICATOR_STYLES[context.theme || "segments"],
        context.indicator_class
      )}
    ></span>
  {/if}

  {#if iconUrl}
    <img
      src={iconUrl}
      alt=""
      class="{icon_size_class} shrink-0 rounded-[3px] object-cover object-center"
    />
  {:else if icon}
    {@const Icon = icon}
    <Icon class="{icon_size_class} shrink-0" />
  {/if}

  <!-- Beside an icon the label keeps to its own width, so the two sit together in the middle. -->
  {#if useIdAsLabel}
    <span class={has_icon ? "" : "w-full text-center"}>{id}</span>
  {/if}

  {@render children?.()}
</button>
