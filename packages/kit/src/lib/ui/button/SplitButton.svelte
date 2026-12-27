<script lang="ts">
  import { untrack } from "svelte";
  import type { Component } from "svelte";
  import {
    Button,
    DropdownPopover,
    DropdownWrapper,
    hideDropdown,
    HoldToConfirmButton,
    IconChevronDown,
    Menu,
    MenuItem,
    toggleDropdown,
    Tooltip
  } from "../../index.js";
  import type { Color } from "../../utils/types.d.ts";

  type Theme = "solid" | "soft" | "outline" | "ghost" | "error";

  type SplitButtonOption = {
    value: string;
    label: string;
    /** Shown beside the option in the menu, gray. */
    caption?: string;
    /** The button's theme while this option is picked; the split button's own otherwise. */
    theme?: Theme;
    color?: Color;
    icon?: Component<{ class?: string }>;
    isDisabled?: boolean;
    /** Makes the button a hold to confirm while this option is picked. */
    isHoldToConfirm?: boolean;
    /** What follows "Hold to" on a held button; the label, lowercased, by default. */
    holdAction?: string;
    onclick?: () => unknown;
  };

  type Props = {
    options: SplitButtonOption[];
    value?: string;
    theme?: Theme;
    size?: "small" | "medium" | "large";
    /** Names the chevron and its menu, such as "Other ways to sign in". */
    menuLabel?: string;
    /** Both halves off. They stay in the Tab order, as a disabled Button does. */
    isDisabled?: boolean;
    /** Only the menu half off, such as when no other option can be picked; the main half still runs. */
    isMenuDisabled?: boolean;
    /** Why the main half is off, in a tooltip over that half. */
    disabledReason?: string;
    /**
     * Why the menu half is off, in a tooltip over the chevron. With none, a split button off as a
     * whole shows `disabledReason` there too.
     */
    menuDisabledReason?: string;
  };

  let {
    options,
    value = $bindable(),
    theme = "solid",
    size = "medium",
    menuLabel = "More options",
    isDisabled = false,
    isMenuDisabled = false,
    disabledReason = "",
    menuDisabledReason = ""
  }: Props = $props();

  // Each half says why it is off in a tooltip of its own, so the reason a pointer or a key finds is
  // the one for the half it is on.
  let is_menu_disabled = $derived(isDisabled || isMenuDisabled);
  let main_reason = $derived(isDisabled ? disabledReason : "");
  let menu_reason = $derived.by(() => {
    if (!is_menu_disabled) return "";
    if (menuDisabledReason) return menuDisabledReason;

    return isDisabled ? disabledReason : "";
  });

  const generated_id = $props.id();
  const dropdown_id = `split-button-${generated_id}`;

  // A menu half that goes off while its menu is open (a capability refresh) closes the menu, so
  // nothing in it can change the action any more. The popover hands focus left in the menu back to
  // the menu half, as it does for every dropdown closed from outside.
  $effect(() => {
    if (!is_menu_disabled) return;

    untrack(() => hideDropdown(dropdown_id));
  });

  // The chevron is as wide as the button is tall, so it stays square at every size.
  const CHEVRON_WIDTHS = { small: "w-6", medium: "w-9", large: "w-12" };
  const HALF_CLASSES = "[--tg-hover-scale:1] [--tg-press-scale:1]";

  let current = $derived(options.find((option) => option.value === value) ?? options[0]);
  let current_theme = $derived(current?.theme ?? theme);
  // A held button always says "Hold to …", as every Kit hold button does.
  let hold_action = $derived(
    current?.holdAction ?? `${current?.label.charAt(0).toLowerCase()}${current?.label.slice(1)}`
  );

  // Each half draws Button's 1px ring all round, so side by side the seam would be two rings.
  // Overlapping the halves by a pixel lays them on one line; soft and ghost, whose rings are
  // invisible, take one faint border instead, and a ghost split button is outlined as a whole.
  let has_visible_ring = $derived(
    current_theme === "solid" || current_theme === "outline" || current_theme === "error"
  );

  // A solid ring matches its fill, so a solid chevron draws its seam in the fill's text color.
  let solid_seam_color = $derived.by(() => {
    let seam_color = "before:bg-white";

    if (!current?.color || current.color === "gray") seam_color = "before:bg-background-100";
    else if (current.color === "amber" || current.color === "lime") seam_color = "before:bg-black";

    return seam_color;
  });

  // The chevron is its button's content rather than its icon, whose stroke Button thickens, and is
  // colored the way Button colors its own icons.
  let chevron_icon_class = $derived.by(() => {
    let icon_color = "text-gray-900";

    if (current_theme === "error") icon_color = "text-white";
    else if (current_theme === "solid" && (current?.color === "amber" || current?.color === "lime"))
      icon_color = "text-black";
    else if (current_theme === "solid" && current?.color && current.color !== "gray")
      icon_color = "text-white";
    else if (current_theme === "solid") icon_color = "text-background-200";

    return `h-4 w-4 ${icon_color}`;
  });

  let chevron_classes = $derived(
    [
      "split-button-chevron rounded-l-none px-0",
      CHEVRON_WIDTHS[size],
      HALF_CLASSES,
      has_visible_ring ? "-ml-px" : "border-l border-gray-alpha-100",
      current_theme === "solid"
        ? `before:absolute before:inset-y-0 before:left-0 before:w-px before:opacity-25 before:content-[''] ${solid_seam_color}`
        : ""
    ]
      .filter(Boolean)
      .join(" ")
  );
</script>

<DropdownWrapper id={dropdown_id} class="inline-flex w-fit">
  <div
    data-split-button
    class={[
      "split-button tg-touch-tight inline-flex items-stretch",
      current_theme === "ghost" &&
        `ring-1 ring-gray-alpha-100 ring-inset ${size === "large" ? "rounded-lg" : "rounded-md"}`
    ]}
    class:is-disabled={isDisabled}
    class:is-menu-disabled={is_menu_disabled}
    class:is-hold={current?.isHoldToConfirm}
  >
    <Tooltip label={main_reason} class="flex leading-normal">
      {#if current?.isHoldToConfirm}
        <HoldToConfirmButton
          {size}
          theme={current_theme}
          color={current.color}
          label={`Hold to ${hold_action}`}
          icon={current.icon}
          class={`split-button-main rounded-r-none ${HALF_CLASSES}`}
          {isDisabled}
          onconfirm={() => current?.onclick?.()}
        />
      {:else}
        <Button
          {size}
          theme={current_theme}
          color={current?.color}
          label={current?.label}
          icon={current?.icon}
          class={`split-button-main rounded-r-none ${HALF_CLASSES}`}
          {isDisabled}
          onclick={() => current?.onclick?.()}
        />
      {/if}
    </Tooltip>
    <Tooltip label={menu_reason} class="flex leading-normal">
      <Button
        {size}
        theme={current_theme}
        color={current?.color}
        ariaLabel={menuLabel}
        aria-haspopup="menu"
        isDisabled={is_menu_disabled}
        class={chevron_classes}
        onclick={() => toggleDropdown(dropdown_id)}
      >
        <IconChevronDown class={chevron_icon_class} />
      </Button>
    </Tooltip>
  </div>
  <DropdownPopover role="presentation" horizontalAlign="right">
    <Menu aria-label={menuLabel}>
      {#each options as option (option.value)}
        <MenuItem
          label={option.label}
          caption={option.caption}
          icon={option.icon}
          isPicked={option.value === current?.value}
          isDisabled={option.isDisabled}
          onclick={() => {
            // The menu fades out as it closes: a pick in that moment changes nothing.
            if (!is_menu_disabled) value = option.value;
          }}
        />
      {/each}
    </Menu>
  </DropdownPopover>
</DropdownWrapper>

<style>
  /* Kit's pressable motion on the whole control, so its halves never part: a little growth under a
     resting pointer and a press to 99%, on Button's spring and timings. A hold to confirm neither
     grows nor presses while it is held, as the hold button does alone; the chevron still does. */
  .split-button {
    transition-property: scale;
    transition-timing-function: var(--motion-spring-snappy);
    transition-duration: var(--motion-spring-snappy-duration);
  }

  @media (hover: hover) and (prefers-reduced-motion: no-preference) {
    .split-button:not(.is-menu-disabled):has(:global(.split-button-chevron:hover)),
    .split-button:not(.is-disabled):not(.is-hold):has(:global(.split-button-main:hover)) {
      scale: 1.01;
    }
  }

  .split-button:not(.is-menu-disabled):has(:global(.split-button-chevron:active)),
  .split-button:not(.is-disabled):not(.is-hold):has(:global(.split-button-main:active)) {
    scale: 0.99;
    transition-timing-function: var(--motion-ease-out);
    transition-duration: var(--motion-duration-quick);
  }
</style>
