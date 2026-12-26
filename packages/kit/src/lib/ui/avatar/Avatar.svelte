<script lang="ts">
  import type { Snippet } from "svelte";
  import type { DOMAttributes } from "svelte/elements";
  import { Badge, Button } from "../../index.js";
  import type { BadgeColor, BadgeTheme } from "../../utils/types.d.ts";

  type Props = {
    id?: string;
    isLoading?: boolean;
    isDisabled?: boolean;
    label?: string;
    icon?: string;
    size?: "small" | "medium" | "large";
    theme?: "solid" | "outline" | "error" | "ghost";
    align?: "left" | "center" | "right";
    class?: string;
    url?: string | undefined | null;
    /**
     * A count over the avatar's shoulder (0 shows nothing, past 99 reads 99+) or true for a dot, as
     * a Button's. Hidden from screen readers, so put it in the label too.
     */
    badge?: number | boolean;
    badgeColor?: BadgeColor;
    badgeTheme?: BadgeTheme;
    children?: Snippet;
  } & DOMAttributes<HTMLButtonElement>;

  let {
    id,
    isLoading = $bindable(false),
    isDisabled = $bindable(false),
    label = undefined,
    icon = undefined,
    size = "medium",
    theme = "ghost",
    align = "center",
    class: classes = "rounded-full",
    url = undefined,
    badge = undefined,
    badgeColor = undefined,
    badgeTheme = "solid",
    children,
    ...props
  }: Props = $props();
  const generated_id = $props.id();
  let component_id = $derived(id ?? generated_id);
</script>

{#snippet avatar()}
  <Button
    id={component_id}
    bind:isLoading
    bind:isDisabled
    {size}
    {theme}
    ariaLabel={label}
    iconUrl={url}
    {align}
    class="rounded-full"
    iconClass={classes}
    {...props}
  ></Button>
{/snippet}

<!-- A badge sits on the circle's shoulder; without one the avatar is the Button alone. -->
{#if badge === undefined}
  {@render avatar()}
{:else}
  <span class="relative inline-flex">
    {@render avatar()}
    <Badge count={badge} color={badgeColor} theme={badgeTheme} placement="round" />
  </span>
{/if}
