<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLButtonAttributes } from "svelte/elements";
  import { BUTTON_THEMES } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { BUTTON_FOCUS_RING, createPressHandlers, holdPresses, readPressClass } from "./press.js";

  type NativeButtonProps = Omit<
    HTMLButtonAttributes,
    "children" | "class" | "disabled" | "id" | "type"
  >;

  /**
   * A whole row or card as one button, or one link: any content, as many lines as it takes. It
   * presses, takes focus and goes off as Button does. Its content is read as its name, so nothing
   * inside may be pressed on its own.
   */
  type Props = {
    id?: string;
    type?: "button" | "reset" | "submit";
    href?: string;
    hrefNewPage?: boolean;
    /**
     * `outline` and `soft` are a card of their own, ringed from the keyboard. `ghost` is a row of a
     * list: the keys light it as the pointer does, with no ring, as a menu's item.
     */
    theme?: "outline" | "soft" | "ghost";
    /** Dims it and holds every press; it stays in the Tab order. Say why with a Tooltip around it. */
    isDisabled?: boolean;
    ariaLabel?: string;
    class?: string;
    children: Snippet;
  } & NativeButtonProps;

  let {
    id = undefined,
    type = "button",
    href = undefined,
    hrefNewPage = false,
    theme = "outline",
    isDisabled = false,
    ariaLabel = undefined,
    class: classes = "",
    children,
    ...props
  }: Props = $props();

  let control_props: any = $derived(isDisabled ? holdPresses(props) : props);

  const press = createPressHandlers({ isUnavailable: () => isDisabled, readProps: () => props });

  let row_class = $derived(
    merge(
      // It only lights under the pointer: a row this wide would grow by several pixels, and it
      // presses to 99% for the same reason.
      "tg-touch-row relative block w-full rounded-md px-3 py-2.5 text-left text-sm font-normal ring-1 ring-inset [--tg-press-scale:0.99]",
      theme === "ghost" ? "focus-visible:bg-hover focus-visible:outline-hidden" : BUTTON_FOCUS_RING,
      theme === "outline" ? "shadow-xs" : "",
      readPressClass(isDisabled),
      BUTTON_THEMES[theme],
      classes
    )
  );
</script>

{#if href}
  <a
    {id}
    {href}
    target={hrefNewPage ? "_blank" : undefined}
    aria-label={ariaLabel}
    aria-disabled={isDisabled ? "true" : undefined}
    class={row_class}
    {...control_props}
    onclick={press.onclick}
    onauxclick={press.onauxclick}
  >
    {@render children()}
  </a>
{:else}
  <button
    {id}
    {type}
    aria-label={ariaLabel}
    aria-disabled={isDisabled ? "true" : undefined}
    class={row_class}
    {...control_props}
    onclick={press.onclick}
  >
    {@render children()}
  </button>
{/if}
