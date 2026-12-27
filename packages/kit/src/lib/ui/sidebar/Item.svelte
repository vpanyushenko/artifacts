<script lang="ts">
  import { page } from "$app/state";
  import { onDestroy, untrack } from "svelte";
  import type { Component, Snippet } from "svelte";
  import { app, Badge, toggleSidebar } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import type { BadgeColor, BadgeTheme } from "../../utils/types.d.ts";
  import { readBadgeCount } from "../badge/badge.js";
  import KeyboardShortcut from "../shortcuts/KeyboardShortcut.svelte";
  import { createSavedShortcutKeys } from "../shortcuts/saved-keys.svelte.js";
  import ShortcutLabel from "../shortcuts/ShortcutLabel.svelte";
  import { TooltipPopover, TooltipWrapper } from "../tooltip/index.js";
  import { computeActiveHref, getActiveContext } from "./context.svelte.js";

  type BadgeProps = {
    /**
     * A count at the row's end (0 shows nothing, past 99 reads 99+) or true for a dot. A screen
     * reader reads the count after the item's name, as "Alerts, 128 items".
     */
    badge?: number | boolean;
    /** Left out, red for a solid or outline badge, gray for soft and ghost. */
    badgeColor?: BadgeColor;
    badgeTheme?: BadgeTheme;
  };

  type Props = BadgeProps &
    (
      | {
          icon?: Component;
          iconSnippet?: Snippet;
          iconClass?: string;
          title?: string;
          shortcut?: string;
          shortcutDisplay?: "auto" | "fade" | "tooltip";
          href: string;
          onclick?: () => void;
          leading?: Snippet;
          children?: Snippet;
          class?: string;
          isActive?: boolean;
        }
      | {
          icon?: Component;
          iconSnippet?: Snippet;
          iconClass?: string;
          title?: string;
          shortcut?: string;
          shortcutDisplay?: "auto" | "fade" | "tooltip";
          onclick: () => void;
          href?: undefined;
          leading?: Snippet;
          children?: Snippet;
          class?: string;
          isActive?: boolean;
        }
    );

  let {
    icon = undefined,
    iconSnippet = undefined,
    iconClass = "h-6 w-6 stroke-2 p-1 text-gray-900",
    title = "",
    shortcut = "",
    shortcutDisplay = "auto",
    href = "",
    onclick = () => {},
    leading,
    children,
    class: classes = "",
    isActive = undefined,
    badge = undefined,
    badgeColor = undefined,
    badgeTheme = "solid"
  }: Props = $props();

  const spoken_count = $derived(readBadgeCount(badge));

  const is_icon_only = $derived(Boolean(icon || iconSnippet) && !title);
  const resolved_display = $derived.by(() => {
    if (shortcutDisplay !== "auto") return shortcutDisplay;

    return is_icon_only ? "tooltip" : "fade";
  });
  const is_fade = $derived(Boolean(shortcut) && resolved_display === "fade");
  // Only shown: the app registers the page once, with registerNavigationShortcut, so its keys work
  // whether or not the sidebar is open. A remapped shortcut shows its saved keys.
  const shown_shortcut = createSavedShortcutKeys(() => shortcut);
  const is_tooltip = $derived(Boolean(shortcut) && resolved_display === "tooltip");

  const label_wrap_class = $derived.by(() => {
    let wrap_class = "flex flex-row items-center space-x-1";

    if (is_fade || is_tooltip) {
      wrap_class = "flex min-w-0 flex-1 flex-row items-center space-x-1";
    } else if (leading) {
      wrap_class = "flex min-w-0 flex-1 flex-row items-center space-x-1";
    }

    return wrap_class;
  });
  const title_class = $derived.by(() => {
    let label_class = "whitespace-nowrap";

    if (is_tooltip) label_class = "min-w-0 flex-1 truncate";
    else if (leading) label_class = "min-w-0 whitespace-normal";

    return label_class;
  });

  function handleClick() {
    if (app.isMobile) {
      toggleSidebar();
    }

    if (onclick) {
      onclick();
    }
  }

  const active_ctx = getActiveContext();

  // Inside a Sidebar, keyboard focus lights the item as the hover does, as a menu's highlight shows
  // where focus is, so it draws no ring; a lone item rings.
  const focus_ring_class = active_ctx
    ? ""
    : "focus-visible:ring-primary focus-visible:ring-focus focus-visible:ring-inset";

  let registered_href = untrack(() => href);
  if (registered_href && active_ctx) active_ctx.register(registered_href);

  $effect(() => {
    if (href === registered_href) return;

    untrack(() => {
      if (registered_href && active_ctx) active_ctx.unregister(registered_href);

      registered_href = href;

      if (registered_href && active_ctx) active_ctx.register(registered_href);
    });
  });

  onDestroy(() => {
    if (registered_href && active_ctx) active_ctx.unregister(registered_href);
  });

  let is_active = $derived.by(() => {
    // A given isActive decides alone, so items whose hrefs differ only by query (which tie in
    // computeActiveHref) can mark exactly one. The page is read only when the route decides.
    if (isActive !== undefined) return isActive;
    if (!href || !active_ctx) return false;

    return computeActiveHref(page.url.pathname, active_ctx.hrefs) === href;
  });

  let item_element: HTMLLIElement | undefined = $state();

  // Inside a Sidebar the sidebar's highlight paints the active item.
  $effect(() => {
    const element = item_element;

    if (!is_active || !element || !active_ctx) return;

    active_ctx.showActiveItem(element);
    return () => active_ctx.hideActiveItem(element);
  });
</script>

{#snippet item_body()}
  <div class={label_wrap_class}>
    {@render leading?.()}

    {#if icon}
      {const Icon = $derived(icon)}
      <Icon class={iconClass} />
    {/if}
    {@render iconSnippet?.()}

    {#if is_fade}
      <ShortcutLabel label={title} keys={shown_shortcut.keys} size="small" />
    {:else if title}
      <p class={title_class}>{title}</p>
    {/if}
    {#if spoken_count}
      <span class="sr-only">, {spoken_count}</span>
    {/if}
  </div>

  <div class={is_fade ? "flex shrink-0 items-center gap-2" : "flex items-center gap-2"}>
    {#if badge !== undefined}
      <span class="tg-sidebar-badge flex shrink-0" data-sidebar-badge>
        <Badge count={badge} color={badgeColor} theme={badgeTheme} />
      </span>
    {/if}
    {@render children?.()}
  </div>
{/snippet}

{#snippet trigger()}
  {#if href}
    <a
      {href}
      class={merge(
        "tg-touch-row group flex w-full items-center justify-between rounded-md py-2 pr-2 pl-3 text-left align-middle text-sm hover:text-gray-1000 focus-visible:outline-hidden",
        focus_ring_class
      )}
      onclick={handleClick}
    >
      {@render item_body()}
    </a>
  {:else}
    <button
      type="button"
      class={merge(
        "tg-touch-row group flex w-full items-center justify-between rounded-md py-2 pr-2 pl-3 text-left align-middle text-sm focus-visible:outline-hidden",
        focus_ring_class
      )}
      onclick={handleClick}
    >
      {@render item_body()}
    </button>
  {/if}
{/snippet}

<!-- Inside a Sidebar the sidebar paints the hover, keyboard focus and the active item; a lone item
     paints its own.
     As wide as its sidebar, it lights under a press as on hover and never shrinks. A Space held on
     its button presses only the button, so the item lights while it holds one that is pressed; inside
     a Sidebar it lights itself only for a press the sidebar's hover is not on. -->
<li
  bind:this={item_element}
  data-sidebar-item
  class={merge(
    "tg-hoverable tg-touch-pass -mx-2 flex w-[calc(100%+1rem)] items-center justify-between rounded-md text-gray-1000",
    active_ctx
      ? "[&:has(:active):not(:hover)]:bg-hover"
      : "hover:bg-hover active:bg-hover has-[:active]:bg-hover",
    is_active && !active_ctx ? "bg-gray-200" : "",
    classes
  )}
>
  {#if is_tooltip}
    <TooltipWrapper class="w-full" warmUp>
      {@render trigger()}
      <TooltipPopover placement="right">
        <KeyboardShortcut keys={shown_shortcut.keys} size="small" hideOnTouch={false} />
      </TooltipPopover>
    </TooltipWrapper>
  {:else}
    {@render trigger()}
  {/if}
</li>

<style>
  /* While the row's shortcut keys show, its badge steps aside so the keys take its place. */
  :global(.group:has([data-tg-hint-visible]) .tg-sidebar-badge) {
    display: none;
  }
</style>
