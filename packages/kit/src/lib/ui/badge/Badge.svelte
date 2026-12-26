<script lang="ts">
  import { BADGE_COLORS, BADGE_DOT_COLORS } from "../../utils/colors.js";
  import { merge } from "../../utils/css.js";
  import type { BadgeColor, BadgeTheme } from "../../utils/types.d.ts";

  type Props = {
    /** A count, where 0 shows nothing and past 99 reads 99+, or true for a dot. */
    count: number | boolean;
    /** Kit's colors or primary. Left out, red for solid and outline, gray for soft and ghost. */
    color?: BadgeColor;
    theme?: BadgeTheme;
    /** In a row's line, over a control's corner, or over a round control's, nearer its edge. */
    placement?: "row" | "corner" | "round";
    class?: string;
  };

  let {
    count,
    color = undefined,
    theme = "solid",
    placement = "row",
    class: classes = ""
  }: Props = $props();

  let shown_color: BadgeColor = $derived(
    color ?? (theme === "solid" || theme === "outline" ? "red" : "gray")
  );
  let text = $derived.by(() => {
    let shown = "";

    if (typeof count === "number" && count > 99) shown = "99+";
    else if (typeof count === "number" && count > 0) shown = String(count);

    return shown;
  });
  let is_shown = $derived(count === true || text !== "");
  let is_row = $derived(placement === "row");
</script>

{#snippet circle()}
  <!-- Hidden from screen readers: whoever shows a count names it, in the row's or button's name. -->
  <span
    aria-hidden="true"
    data-badge
    class={merge(
      "flex shrink-0 items-center justify-center rounded-full leading-none font-semibold",
      text ? BADGE_COLORS[theme][shown_color] : BADGE_DOT_COLORS[theme][shown_color],
      text && is_row ? "h-5 min-w-5 px-1.5 text-[11px]" : "",
      text && !is_row ? "h-4 min-w-4 px-1 text-[10px]" : "",
      text ? "" : "h-2 w-2",
      !text && is_row ? "mx-1.5" : "",
      is_row ? classes : ""
    )}
  >
    {text}
  </span>
{/snippet}

{#if is_shown && is_row}
  <!-- As tall as a line of text, so a dot sits on the label's middle even in a row aligned to its
       top, such as a menu item whose label wraps. -->
  <span class="flex h-5 shrink-0 items-center">{@render circle()}</span>
{:else if is_shown}
  <!-- Over a control the badge sits on a ring of the surface, so it parts from the control's edge;
       over a round one it comes in to meet the circle, whose square corner is empty. -->
  <span
    class={merge(
      "pointer-events-none absolute rounded-full bg-background-100 p-0.5",
      placement === "round" ? "-top-0.5 -right-0.5" : "-top-1.5 -right-1.5",
      classes
    )}
  >
    {@render circle()}
  </span>
{/if}
