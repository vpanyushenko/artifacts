<script lang="ts">
  import type { Component } from "svelte";
  import { Badge, CHIP_COLORS, KeyboardShortcut } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import type { BadgeColor, BadgeTheme, ChipColor } from "../../utils/types.d.ts";
  import { readBadgeCount } from "../badge/badge.js";

  type Props = {
    label: string;
    /** Text on the right of the row, such as a count or a status. */
    caption?: string;
    /**
     * A short tag drawn as a chip right after the label, such as Recommended, the way a question's
     * recommended choice is tagged. Read as part of the item's name.
     */
    chip?: string;
    /** Left out, gray; green for a recommended choice. */
    chipColor?: ChipColor;
    /**
     * A line of text under the label, saying what the choice does, wrapping within the menu's
     * width. A screen reader reads it as the item's description, after its name.
     */
    description?: string;
    /** `warning` draws the caption in amber. */
    captionTone?: "muted" | "warning";
    icon?: Component<{ class?: string }>;
    /** Keys shown at the end of the row; the app registers the shortcut itself. */
    shortcut?: string;
    /**
     * A count before the shortcut (0 shows nothing, past 99 reads 99+) or true for a dot. A screen
     * reader reads the count after the item's name, as "Alerts, 128 items".
     */
    badge?: number | boolean;
    /** Left out, red for a solid or outline badge, gray for soft and ghost. */
    badgeColor?: BadgeColor;
    badgeTheme?: BadgeTheme;
    /** Makes the row one choice of a single pick: true is the chosen one. */
    isPicked?: boolean;
    isDisabled?: boolean;
    href?: string;
    onclick?: (event: MouseEvent) => void;
    class?: string;
  };

  let {
    label,
    caption = undefined,
    chip = undefined,
    chipColor = "gray",
    description = undefined,
    captionTone = "muted",
    icon: Icon = undefined,
    shortcut = undefined,
    badge = undefined,
    badgeColor = undefined,
    badgeTheme = "solid",
    isPicked = undefined,
    isDisabled = false,
    href = undefined,
    onclick = undefined,
    class: classes = ""
  }: Props = $props();

  const spoken_count = $derived(readBadgeCount(badge));
  const description_id = $props.id();

  // A row given isPicked is one choice of a single pick; its highlight is drawn by the Menu, which
  // keeps it under the moving highlight.
  let role = $derived(isPicked === undefined ? "menuitem" : "menuitemradio");

  let row_classes = $derived(
    merge(
      "tg-touch-row text-gray-1000 flex min-h-8 w-full shrink-0 items-start gap-2.5 rounded-md px-2 py-1.5 text-left text-sm font-normal no-underline transition-colors duration-[var(--motion-duration-base)] ease-[var(--motion-ease-out)] focus:outline-hidden",
      isDisabled ? "cursor-not-allowed opacity-50" : "",
      classes
    )
  );
</script>

<!-- A chip follows the label on its line, wrapping with it, as a question's Recommended tag does.
     The space before it keeps it apart from the label's last word in the item's name. -->
{#snippet labelText()}
  <span class="min-w-0 flex-1 leading-5 break-words"
    >{label}{#if chip}{" "}<span
        data-menu-item-chip
        class={[
          "ml-0.5 inline-block rounded-sm px-1.5 align-[1px] text-xs leading-[18px] font-medium whitespace-nowrap ring-1 ring-inset",
          CHIP_COLORS[chipColor]
        ]}>{chip}</span
      >{/if}{#if spoken_count}<span class="sr-only">, {spoken_count}</span>{/if}</span
  >
{/snippet}

{#snippet captionText()}
  {#if caption}
    <!-- The caption gives way before the label: it wraps within at most 45% of the row, so a short
         label never wraps for a long caption. The space before it is never drawn between the two
         boxes; the row's text read without its layout (textContent) has it between the words. -->
    {" "}<span
      data-menu-item-caption
      class={[
        "max-w-[45%] min-w-0 text-right text-xs leading-5 font-normal break-words tabular-nums",
        captionTone === "warning" ? "text-amber-900" : "text-gray-800"
      ]}
    >
      {caption}
    </span>
  {/if}
{/snippet}

{#snippet content()}
  {#if Icon}
    <span class="flex h-5 w-4 shrink-0 items-center justify-center text-gray-900">
      <Icon class="h-4 w-4" />
    </span>
  {/if}
  {#if description}
    <!-- The label and caption on a line, and the description under both, across the row. It is
         out of the item's name, which its text would otherwise join, and read as its description. -->
    <span class="flex min-w-0 flex-1 flex-col gap-0.5">
      <span class="flex min-w-0 items-start gap-2.5"
        >{@render labelText()}{@render captionText()}</span
      >
      <span
        id={description_id}
        aria-hidden="true"
        data-menu-item-description
        class="text-xs leading-4 break-words text-gray-800">{description}</span
      >
    </span>
  {:else}
    {@render labelText()}{@render captionText()}
  {/if}
  {#if badge !== undefined}
    <Badge count={badge} color={badgeColor} theme={badgeTheme} />
  {/if}
  {#if shortcut}
    <span class="flex h-5 shrink-0 items-center"
      ><KeyboardShortcut keys={shortcut} size="small" /></span
    >
  {/if}
{/snippet}

{#if href && !isDisabled}
  <a
    {href}
    {role}
    aria-checked={isPicked}
    tabindex="-1"
    aria-describedby={description ? description_id : undefined}
    data-shortcut={shortcut || undefined}
    class={row_classes}
    {onclick}
  >
    {@render content()}
  </a>
{:else}
  <button
    type="button"
    {role}
    aria-checked={isPicked}
    aria-disabled={isDisabled ? "true" : undefined}
    tabindex="-1"
    aria-describedby={description ? description_id : undefined}
    data-shortcut={shortcut || undefined}
    class={row_classes}
    onclick={isDisabled ? undefined : onclick}
  >
    {@render content()}
  </button>
{/if}
