<script lang="ts">
  import { followLink } from "#lib/utils/follow-link.js";
  import type { BadgeColor, BadgeTheme, Color } from "#lib/utils/types.d.ts";
  import { navigating } from "$app/state";
  import type { Component, Snippet } from "svelte";
  import type { HTMLButtonAttributes } from "svelte/elements";
  import { prefersReducedMotion } from "svelte/motion";
  import {
    app,
    Badge,
    BUTTON_COLORS,
    Chip,
    IconBell,
    IconCalendar,
    IconCheck,
    IconChevronDown,
    IconChevronLeft,
    IconChevronRight,
    IconClose,
    IconCopy,
    IconEdit,
    IconLink,
    IconMenu,
    IconMinus,
    IconMore,
    IconPlus,
    IconRefresh,
    IconSettings,
    IconSortAsc,
    IconSortDesc,
    IconTrash,
    IconUpload,
    Progress,
    Spinner,
    BUTTON_THEMES as THEMES
  } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import {
    getContext as getDropdownContext,
    getMenuContext,
    getPopoverContext
  } from "../dropdown/context.svelte.js";
  import KeyboardShortcut from "../shortcuts/KeyboardShortcut.svelte";
  import { createSavedShortcutKeys } from "../shortcuts/saved-keys.svelte.js";
  import { createShortcutHint } from "../shortcuts/shortcut-hint.svelte.js";
  import ShortcutLabel from "../shortcuts/ShortcutLabel.svelte";
  import { registerShortcut } from "../shortcuts/shortcuts.svelte.js";
  import AnchoredTooltip from "../tooltip/AnchoredTooltip.svelte";
  import { getContext as getTooltipContext } from "../tooltip/context.svelte.js";
  import { TooltipPopover, TooltipWrapper } from "../tooltip/index.js";
  import { LABEL_END_SIZES, readLabelEndTone } from "./label-end.js";
  import { resolveNavigationLoading } from "./loading.js";
  import { BUTTON_FOCUS_RING, createPressHandlers, holdPresses, readPressClass } from "./press.js";

  const in_popover = Boolean(getPopoverContext());
  const in_menu = getMenuContext();
  const dropdown_context = getDropdownContext();
  const surrounding_tooltip = getTooltipContext();

  type NativeButtonProps = Omit<
    HTMLButtonAttributes,
    "children" | "class" | "color" | "disabled" | "form" | "id" | "size" | "type"
  >;

  type Props = {
    id?: string;
    type?: "button" | "reset" | "submit";
    /**
     * Busy: takes no press, as isDisabled, and shows one loading mark, keeping its label and width.
     * With an icon, a spinner takes the icon's place; with none, the label shimmers. A button that
     * will load should carry an icon, so it shows the spinner as the kit's other loading buttons
     * do.
     */
    isLoading?: boolean;
    isDisabled?: boolean;
    label?: string;
    /**
     * A chip at the end of the label, such as a version, that always stays whole: only the label
     * before it shortens. While the label is cut, a tooltip shows it all.
     */
    labelEnd?: string;
    icon?:
      | "right"
      | "left"
      | "add"
      | "plus"
      | "chevronRight"
      | "arrowRight"
      | "chevronLeft"
      | "arrowLeft"
      | "trash"
      | "more"
      | "refresh"
      | "edit"
      | "settings"
      | "bell"
      | "close"
      | "menu"
      | "minus"
      | "asc"
      | "desc"
      | "copy"
      | "check"
      | "calendar"
      | "link"
      | "upload"
      | `https://${string}`
      | `http://${string}`
      | Component;
    percent?: number;
    /**
     * A count over the corner (0 shows nothing, past 99 reads 99+) or true for a dot. Hidden from
     * screen readers, so put the count in ariaLabel too.
     */
    badge?: number | boolean;
    /** Left out, red for a solid or outline badge, gray for soft and ghost. */
    badgeColor?: BadgeColor;
    badgeTheme?: BadgeTheme;
    href?: string;
    size?: "small" | "medium" | "large" | "xlarge";
    /**
     * Left out, solid, or outline for a button with only an icon, which is meant to be quiet; one
     * that asks for `solid` outright is solid. `soft` is a quiet filled button, for a step's main
     * action when solid is too heavy.
     */
    theme?: "solid" | "soft" | "ghost" | "outline" | "error";
    color?: Color;
    align?: "left" | "center" | "right";
    iconUrl?: string | null | undefined;
    ariaLabel?: string;
    form?: string;
    class?: string;
    iconClass?: string;
    /**
     * Turns the icon by this many degrees, on Kit's motion as it changes, such as 180 for a chevron
     * while what it opens is open. Under reduced motion it turns at once.
     */
    iconRotation?: number;
    hrefNewPage?: boolean;
    shortcut?: string;
    /**
     * Where the shortcut's keys show while the pointer rests on the button or focus reaches it.
     * "auto": "fade" for a button that is a row (left-aligned, as a full-width row is, or a row of
     * a menu or popover), as a sidebar link fades, and "tooltip" for any other. "fade" lays them
     * over the end of the label, which fades out under them where they meet it; "tooltip" shows
     * them above the button. Neither adds width. An unavailable button shows no keys tooltip, since
     * its shortcut does nothing.
     */
    shortcutDisplay?: "auto" | "fade" | "tooltip";
    shortcutDescription?: string;
    shortcutGroup?: string;
    autoRegister?: boolean;
    /**
     * Opens a menu: draws Kit's down chevron after the label and sets aria-haspopup="menu", with
     * aria-expanded following the DropdownWrapper it sits in.
     */
    hasMenu?: boolean;
    children?: Snippet;
  } & NativeButtonProps;

  let {
    id,
    isLoading = $bindable(false),
    isDisabled = $bindable(false),
    label = undefined,
    labelEnd = undefined,
    icon = undefined,
    percent = $bindable(undefined),
    badge = undefined,
    badgeColor = undefined,
    badgeTheme = "solid",
    href = undefined,
    hrefNewPage = false,
    size = "medium",
    theme = undefined,
    color = "gray",
    align = "center",
    form = undefined,
    type = typeof form === "string" ? "submit" : "button",
    class: classes = "",
    iconClass = "",
    iconRotation = undefined,
    children,
    iconUrl = undefined,
    ariaLabel = undefined,
    shortcut = "",
    shortcutDisplay = "auto",
    shortcutDescription = "",
    shortcutGroup = "Actions",
    autoRegister = true,
    hasMenu = false,
    role = undefined,
    tabindex = undefined,
    ...props
  }: Props = $props();
  const generated_id = $props.id();
  let component_id = $derived(id ?? generated_id);

  let is_disabled = $derived(isLoading || isDisabled);
  let is_loading = $derived(isLoading || app.loading.includes(component_id));
  let is_unavailable = $derived(is_loading || is_disabled);
  let control_props: any = $derived(is_unavailable ? holdPresses(props) : props);
  const press = createPressHandlers({
    isUnavailable: () => is_unavailable,
    readProps: () => props
  });

  let is_navigating = $derived(navigating.to !== null);
  let was_loading_before_nav = $state(false);
  let resolved_icon_url = $derived(
    iconUrl || (typeof icon === "string" && icon.startsWith("http") ? icon : undefined)
  );
  let resolved_icon = $derived(resolved_icon_url ? undefined : icon);
  let derived_theme = $derived(theme ?? (!label && resolved_icon ? "outline" : "solid"));

  // An icon's, spinner's or progress ring's size unless iconClass gives one, a step bigger on an
  // xlarge button.
  let icon_size_class = $derived(size === "xlarge" ? "h-5 w-5" : "h-4 w-4");
  let icon_color = $derived(readThemeIconColor());
  // The icon's own classes: its size and its theme's color, with iconClass over them, so a size
  // there sizes the icon (and the box that fits it), a rotate turns it once and a color wins.
  let icon_class = $derived(merge(icon_size_class, icon_color, iconClass));

  function readThemeIconColor() {
    if (derived_theme === "solid") {
      let solid_icon_color = "text-white";

      if (color === "gray") solid_icon_color = "text-background-200";
      else if (color === "amber" || color === "lime") solid_icon_color = "text-black";

      return solid_icon_color;
    } else if (derived_theme === "error") {
      return "text-white";
    } else if (derived_theme === "outline" || derived_theme === "soft") {
      return "text-gray-900";
    } else if (derived_theme === "ghost") {
      return "text-gray-900";
    }

    return "";
  }

  let is_icon = $derived(Boolean(resolved_icon_url || resolved_icon));
  // A loading button with a label and no icon has no place for a spinner: its label shimmers
  // instead, keeping its width, so it never shows two loading marks. Under reduced motion no light
  // sweeps, so there a spinner comes in before the label.
  let is_label_shimmering = $derived(
    is_loading && Boolean(label) && !is_icon && !percent && !prefersReducedMotion.current
  );
  let shown_label_end = $derived(label ? labelEnd : undefined);
  let whole_label = $derived([label, shown_label_end].filter(Boolean).join(" "));

  // A labeled button in a popover spans it, a row as a menu's are.
  let is_popover_row = $derived(in_popover && Boolean(label) && !is_icon);

  const has_shortcut = $derived(Boolean(shortcut));
  const shown_shortcut = createSavedShortcutKeys(() => shortcut);
  // A row has room at its end for the keys, as a sidebar link does: a left-aligned button is one,
  // since aligning its words only shows when it is wider than them. A button anywhere else shows
  // them in a tooltip. Fade lays them over the label (ShortcutLabel), so it needs one, with no chip
  // at its end, which they would cover.
  let is_row = $derived(Boolean(in_menu) || is_popover_row || align === "left");
  const resolved_shortcut_display = $derived.by(() => {
    if (!has_shortcut) return "none";

    let mode = shortcutDisplay;

    if (mode === "auto") mode = is_row ? "fade" : "tooltip";

    return mode === "fade" && label && !shown_label_end ? "fade" : "tooltip";
  });
  const show_fade_label = $derived(resolved_shortcut_display === "fade");
  const show_tooltip_hint = $derived(resolved_shortcut_display === "tooltip");
  const has_tooltip_keys = $derived(show_tooltip_hint && !is_unavailable);

  let label_element: HTMLElement | undefined = $state();
  let label_end_class = $derived(
    merge(LABEL_END_SIZES[size].chip, readLabelEndTone({ theme: derived_theme, color }))
  );

  // A button with a label end has one tooltip, for the whole label while it's cut and for its
  // shortcut's keys. Whether it's cut is read as the tooltip shows.
  const label_hint = createShortcutHint({ canShow: () => isLabelCut() || has_tooltip_keys });

  // A Tooltip around the button with something to say shows alone.
  function isLabelCut() {
    if (!label_element || (surrounding_tooltip && surrounding_tooltip.popover_count > 0)) {
      return false;
    }

    return label_element.scrollWidth - label_element.clientWidth > 1;
  }

  // Keybinding action reads the latest props at call time, so the write-only registration effect
  // never depends on the (frequently inline) `onclick` identity.
  function fireShortcut() {
    if (is_unavailable) return;

    const consumer_onclick = (props as any).onclick;

    if (typeof consumer_onclick === "function") {
      consumer_onclick();
    } else if (href) {
      followLink({ href });
    }
  }

  // Write-only registration for the button's mount lifetime. Reads only its own props, never
  // reactive registry state, and returns the disposer — so register() -> notify() cannot
  // re-invalidate it (no effect_update_depth loop). A page-mounted button => page scope,
  // auto-unregistered on unmount.
  $effect(() => {
    if (!autoRegister || !shortcut) return;

    try {
      return registerShortcut({
        keys: shortcut,
        description: shortcutDescription || whole_label || ariaLabel || shortcut,
        group: shortcutGroup,
        action: fireShortcut,
        getElement: () => document.getElementById(component_id),
        ...(href ? { href } : {})
      });
    } catch {
      return undefined;
    }
  });

  $effect(() => {
    const next = resolveNavigationLoading({
      is_navigating,
      is_loading,
      was_loading_before_nav
    });

    was_loading_before_nav = next.was_loading_before_nav;

    if (next.clear_loading) {
      isLoading = false;
      app.loading = app.loading.filter((l) => l !== component_id);
    }
  });

  let button_class = $derived(
    merge(
      "relative flex items-center justify-center rounded-md text-center text-sm font-semibold ring-1 ring-inset",
      derived_theme === "ghost" ? "" : "shadow-xs",
      in_menu ? "focus-visible:outline-hidden" : BUTTON_FOCUS_RING,
      readPressClass(is_unavailable),
      // A ghost button is a menu item or a quiet action in a row; it presses without growing.
      derived_theme === "ghost" ? "" : "tg-grows",
      in_menu ? "tg-touch-row" : "tg-touch-target",
      label ? "px-3" : "",
      size === "xlarge" ? "h-14 min-w-14 rounded-xl text-lg" : "",
      size === "xlarge" && label ? "px-6" : "",
      size === "large" ? "h-12 min-w-12 rounded-lg" : "",
      size === "medium" ? "h-9 min-w-9" : "",
      size === "small" ? "h-6 min-w-6" : "",
      shown_label_end && !hasMenu ? LABEL_END_SIZES[size].button : "",
      is_popover_row ? "w-full" : "",
      show_fade_label ? "group" : "",
      THEMES[derived_theme],
      derived_theme === "solid" ? BUTTON_COLORS[color] : "",
      classes
    )
  );

  // A menu button reports whether its DropdownWrapper's menu shows; outside one it cannot tell.
  let menu_expanded = $derived(
    hasMenu && dropdown_context ? app.dropdownId === dropdown_context.id : undefined
  );
  // The chevron a step smaller on a small button, as a FilterBar chip's.
  let chevron_class = $derived.by(() => {
    let box = "h-4 w-4";

    if (size === "small") box = "h-3 w-3";
    else if (size === "xlarge") box = "h-5 w-5";

    return box;
  });

  let anchor_tabindex = $derived.by(() => {
    let value: typeof tabindex = undefined;

    if (in_menu) value = -1;
    else if (tabindex !== undefined) value = tabindex;

    return value;
  });
</script>

{#snippet button_content()}
  {#if is_loading || percent || resolved_icon || resolved_icon_url || label}
    <span
      class="flex h-full w-full items-center"
      class:justify-center={align !== "right" && align !== "left"}
      class:justify-start={align === "left"}
      class:justify-end={align === "right"}
    >
      {#if percent}
        <span
          class={merge(`flex ${icon_size_class} items-center justify-center`, iconClass)}
          class:mr-2={label}
        >
          {#if derived_theme === "solid"}
            <Progress bind:percent color="light" />
          {:else if derived_theme === "error"}
            <Progress bind:percent color="red" />
          {:else}
            <Progress bind:percent color="dark" />
          {/if}
        </span>
      {:else if is_loading && !is_label_shimmering}
        <span class="flex items-center justify-center" class:mr-2={label}>
          <Spinner class={merge(icon_size_class, iconClass)}></Spinner>
        </span>
      {/if}

      {#if resolved_icon && !is_loading && !percent}
        <div
          class="flex h-full items-center justify-center"
          class:w-full={!label}
          class:pr-2={label}
        >
          <!-- The box fits the icon and turns, so a rotate in iconClass, on the icon, never adds to
               it. -->
          <div
            class={`flex items-center justify-center transition-[rotate] duration-[var(--motion-duration-base)] ease-[var(--motion-ease-out)] motion-reduce:transition-none`}
            style:rotate={iconRotation === undefined ? undefined : `${iconRotation}deg`}
          >
            {#if resolved_icon === "plus" || resolved_icon === "add"}
              <IconPlus class={icon_class} />
            {:else if resolved_icon === "chevronRight" || resolved_icon === "arrowRight" || resolved_icon === "right"}
              <IconChevronRight class={icon_class} />
            {:else if resolved_icon === "chevronLeft" || resolved_icon === "arrowLeft" || resolved_icon === "left"}
              <IconChevronLeft class={icon_class} />
            {:else if resolved_icon === "trash"}
              <IconTrash class={icon_class} />
            {:else if resolved_icon === "more"}
              <IconMore class={icon_class} />
            {:else if resolved_icon === "refresh"}
              <IconRefresh class={icon_class} />
            {:else if resolved_icon === "bell"}
              <IconBell class={icon_class} />
            {:else if resolved_icon === "close"}
              <IconClose class={icon_class} />
            {:else if resolved_icon === "menu"}
              <IconMenu class={icon_class} />
            {:else if resolved_icon === "edit"}
              <IconEdit class={icon_class} />
            {:else if resolved_icon === "minus"}
              <IconMinus class={icon_class} />
            {:else if resolved_icon === "asc"}
              <IconSortAsc class={icon_class} />
            {:else if resolved_icon === "desc"}
              <IconSortDesc class={icon_class} />
            {:else if resolved_icon === "settings"}
              <IconSettings class={icon_class} />
            {:else if resolved_icon === "copy"}
              <IconCopy class={icon_class} />
            {:else if resolved_icon === "check"}
              <IconCheck class={icon_class} />
            {:else if resolved_icon === "calendar"}
              <IconCalendar class={icon_class} />
            {:else if resolved_icon === "link"}
              <IconLink class={icon_class} />
            {:else if resolved_icon === "upload"}
              <IconUpload class={icon_class} />
            {:else if resolved_icon && typeof resolved_icon !== "string"}
              {const Icon = $derived(resolved_icon)}
              <Icon class={merge("max-h-6 max-w-6 stroke-2", icon_class)} />
            {/if}
          </div>
        </div>
      {/if}

      {#if resolved_icon_url && !is_loading && !percent}
        <img
          src={resolved_icon_url}
          alt=""
          class={merge(
            "aspect-square rounded-md object-cover object-center",
            size === "xlarge" ? "h-14 w-14" : "",
            size === "large" ? "h-12 w-12" : "",
            size === "medium" ? "h-9 w-9" : "",
            size === "small" ? "h-6 w-6" : "",
            label ? "mr-2" : "",
            iconClass
          )}
        />
      {/if}

      {#if label}
        {#if show_fade_label}
          <ShortcutLabel
            {label}
            keys={shown_shortcut.keys}
            size="small"
            fit="label"
            class={merge("w-full", is_label_shimmering ? "tg-button-label-shimmer" : "")}
          />
        {:else if shown_label_end}
          <!-- The label gives up all its room before its end gives any, which only a button narrower
               than the end asks of it. -->
          <span class="flex min-w-0 items-center">
            <span
              bind:this={label_element}
              class="min-w-0 shrink-[1000000] truncate"
              class:tg-button-label-shimmer={is_label_shimmering}>{label}</span
            >
            <span class="ml-2 flex min-w-0 shrink">
              <Chip class={label_end_class} popKey={shown_label_end}>
                <span class="min-w-0 truncate">{shown_label_end}</span>
              </Chip>
            </span>
          </span>
        {:else}
          <span
            class="truncate text-center text-ellipsis whitespace-nowrap"
            class:w-min={is_loading}
            class:w-full={is_loading}
            class:tg-button-label-shimmer={is_label_shimmering}
          >
            {label}
          </span>
        {/if}
      {/if}

      {#if hasMenu}
        <span class="ml-1.5 flex shrink-0 items-center" data-button-menu-chevron>
          <IconChevronDown class={merge(chevron_class, icon_color)} />
        </span>
      {/if}
    </span>
  {/if}

  {#if badge !== undefined}
    <Badge count={badge} color={badgeColor} theme={badgeTheme} placement="corner" />
  {/if}

  {@render children?.()}
{/snippet}

{#snippet control()}
  {#if href}
    <a
      id={component_id}
      {href}
      target={hrefNewPage ? "_blank" : undefined}
      role={in_menu ? "menuitem" : role}
      aria-label={ariaLabel}
      aria-disabled={is_unavailable ? "true" : undefined}
      aria-busy={is_loading ? "true" : undefined}
      aria-haspopup={hasMenu ? "menu" : undefined}
      aria-expanded={menu_expanded}
      tabindex={anchor_tabindex}
      class={button_class}
      {...control_props}
      {@attach shown_label_end ? label_hint.attach : undefined}
      onclick={press.onclick}
      onauxclick={press.onauxclick}
    >
      {@render button_content()}
    </a>
  {:else}
    <button
      id={component_id}
      {type}
      role={in_menu ? "menuitem" : role}
      tabindex={in_menu ? -1 : tabindex}
      aria-label={ariaLabel}
      aria-busy={is_loading ? "true" : undefined}
      aria-disabled={is_unavailable ? "true" : undefined}
      aria-haspopup={hasMenu ? "menu" : undefined}
      aria-expanded={menu_expanded}
      class={button_class}
      {form}
      {...control_props}
      {@attach shown_label_end ? label_hint.attach : undefined}
      onclick={press.onclick}
    >
      {@render button_content()}
    </button>
  {/if}
{/snippet}

{#if shown_label_end}
  {@render control()}
  <AnchoredTooltip anchorId={component_id} isShowing={label_hint.is_visible}>
    <span class="flex items-center gap-2">
      {#if isLabelCut()}
        <!-- The button's name says it already, so a screen reader hears it once. -->
        <span aria-hidden="true">{whole_label}</span>
      {/if}
      {#if has_tooltip_keys}
        <KeyboardShortcut keys={shown_shortcut.keys} size="small" hideOnTouch={false} />
      {/if}
    </span>
  </AnchoredTooltip>
{:else if show_tooltip_hint}
  <!-- A frame with no box of its own, so the button keeps its place and width (a w-full or flex-1
       button stays so); the tooltip is placed against the button inside it. -->
  <TooltipWrapper class="contents" warmUp>
    {@render control()}
    {#if !is_unavailable}
      <TooltipPopover>
        <KeyboardShortcut keys={shown_shortcut.keys} size="small" hideOnTouch={false} />
      </TooltipPopover>
    {/if}
  </TooltipWrapper>
{:else}
  {@render control()}
{/if}

<style>
  /* A light sweeps across a loading label, which stays whole. Under reduced motion a spinner marks the
     button instead; until the page hydrates, its label holds still. */
  :global(.tg-button-label-shimmer) {
    background-image: linear-gradient(
      90deg,
      currentColor 0%,
      currentColor 38%,
      color-mix(in srgb, currentColor 30%, transparent) 50%,
      currentColor 62%,
      currentColor 100%
    );
    background-size: 250% 100%;
    background-clip: text;
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    animation: tg-button-label-shimmer 1.6s linear infinite;
  }

  @keyframes -global-tg-button-label-shimmer {
    from {
      background-position: 100% 0;
    }

    to {
      background-position: 0% 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    :global(.tg-button-label-shimmer) {
      animation: none;
      -webkit-text-fill-color: currentColor;
    }
  }
</style>
