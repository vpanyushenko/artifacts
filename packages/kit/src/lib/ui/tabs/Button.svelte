<script lang="ts">
  import type { Component, Snippet } from "svelte";
  import type { HTMLButtonAttributes } from "svelte/elements";
  import { app } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { createShortcutHint } from "../shortcuts/shortcut-hint.svelte.js";
  import AnchoredTooltip from "../tooltip/AnchoredTooltip.svelte";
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
    /**
     * Turns this one option off, dimmed as Kit's other controls are: a press picks nothing, and the
     * arrows, Home and End skip it. Going off while picked, it stays picked and keeps focus.
     */
    isDisabled?: boolean;
    /**
     * Why it's off, in Kit's tooltip: under the pointer, at a finger's tap, and as a key passes it.
     * A screen reader reads it with the option.
     */
    disabledReason?: string;
    children?: Snippet;
    class?: string;
  } & HTMLButtonAttributes;

  let {
    id,
    useIdAsLabel = true,
    icon = undefined,
    iconUrl = undefined,
    isDisabled = false,
    disabledReason = "",
    children,
    class: classes = "",
    ...props
  }: Props = $props();

  const context = getContext();
  if (!context) throw new Error("TabsButton must be used within TabsWrapper");

  const reason_id = $props.id();
  // Its own id, since two bars on a page may share a tab's.
  const reason_anchor_id = `${reason_id}-anchor`;
  const hint = createShortcutHint();

  let button_element: HTMLButtonElement | undefined = $state();

  let is_off = $derived(isDisabled || context.is_disabled);
  // A bar that is off as a whole is dimmed as one, and gives its reason in the Tooltip around it.
  let is_off_alone = $derived(isDisabled && !context.is_disabled);
  let has_reason = $derived(is_off_alone && Boolean(disabledReason));

  // The option holding the keys' focus says why as it goes off.
  $effect(() => {
    if (!has_reason || document.activeElement !== button_element) return;
    if ("keyboard" in document.documentElement.dataset) context.explained_tab_id = id;
  });

  let has_icon = $derived(Boolean(icon || iconUrl));
  // A small bar's selected box is 16px tall, so its icons are 14px and keep clear of its edges.
  let icon_size_class = $derived(context.size === "small" ? "h-3.5 w-3.5" : "h-4 w-4");

  const THEMES_STYLES = {
    segments: "relative py-2 flex-1 px-2 h-full",
    // The inset overlay keeps the hover pill inside the horizontally scrolling track. Keyboard focus
    // draws nothing on a tab: the arrows select as they move, so the bar shows it (its ring, or the
    // selected tab's line) and the selected tab's mark is where it is.
    tabs: "relative flex-none px-6 before:absolute before:inset-x-0 before:inset-y-1 before:-z-10 before:rounded-md before:transition-colors before:duration-[var(--motion-duration-quick)] before:ease-[var(--motion-ease-out)] before:content-['']"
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
  bind:this={button_element}
  {id}
  class={merge(
    SIZE_STYLES[context.size || "large"],
    THEMES_STYLES[context.theme || "segments"],
    compact_tab_class,
    "z-[1] flex items-center justify-center gap-1.5 py-2 text-sm font-medium whitespace-nowrap transition-colors duration-[var(--motion-duration-gentle)] ease-[var(--motion-ease-out)] focus-visible:outline-hidden",
    segment_rounding_class,
    context.theme === "tabs" && !isDisabled ? "hover:before:bg-hover hover:before:duration-0" : "",
    context.theme === "tabs" && context.loading && context.active_tab_id === id
      ? "animate-pulse before:bg-gray-200"
      : "",
    // The tablist's own cursor shows through, and a tab neither hovers nor takes a press.
    context.is_disabled ? "pointer-events-none" : "",
    is_off_alone ? "cursor-not-allowed opacity-50" : "",
    classes,
    // The phone rule must override a consumer's desktop flex class.
    is_full_width_segment ? "flex-1" : ""
  )}
  role="tab"
  aria-selected={context.active_tab_id === id}
  aria-disabled={is_off ? "true" : undefined}
  tabindex={context.active_tab_id === id ? 0 : -1}
  type="button"
  class:text-gray-1000={context.active_tab_id === id}
  class:text-gray-900={context.active_tab_id !== id}
  {...props}
  aria-describedby={[props["aria-describedby"], has_reason ? reason_id : ""]
    .filter(Boolean)
    .join(" ") || undefined}
  {@attach has_reason ? hint.attach : undefined}
  onmousedown={(event) => {
    // A press on an option that's off leaves focus where it was, on the picked one.
    if (is_off) event.preventDefault();
    else props.onmousedown?.(event);
  }}
  onclick={(event) => {
    // Enter or Space on a disabled tab still clicks it.
    if (is_off) return;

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

  {#if has_reason}
    <span id={reason_anchor_id} class="pointer-events-none absolute inset-0"></span>
  {/if}
</button>

{#if has_reason}
  <span id={reason_id} hidden data-tooltip-description>{disabledReason}</span>
  <AnchoredTooltip
    anchorId={reason_anchor_id}
    isShowing={hint.is_visible || context.explained_tab_id === id}
  >
    <p>{disabledReason}</p>
  </AnchoredTooltip>
{/if}
