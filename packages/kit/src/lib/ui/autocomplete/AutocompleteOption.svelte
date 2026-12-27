<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { merge } from "../../utils/css.js";
  import { getAutocompleteContext } from "./context.svelte.js";

  type Props = {
    item: any;
    index: number;
    isSelected?: boolean;
    children: Snippet;
    class?: string;
  } & Omit<
    HTMLAttributes<HTMLDivElement>,
    "aria-disabled" | "aria-selected" | "children" | "class" | "id" | "role" | "tabindex"
  >;

  let {
    item,
    index,
    isSelected = undefined,
    children,
    class: classes = "",
    onpointermove: consumer_onpointermove,
    onmousedown: consumer_onmousedown,
    onclick: consumer_onclick,
    onkeydown: consumer_onkeydown,
    ...props
  }: Props = $props();

  const context = getAutocompleteContext();
  let is_active = $derived(context.isActive(index));
  let is_disabled = $derived(context.isDisabled(item, index));

  function handlePointermove(
    event: PointerEvent & { currentTarget: EventTarget & HTMLDivElement }
  ) {
    consumer_onpointermove?.(event);

    if (!event.defaultPrevented) context.setActive(item, index, "pointer");
  }

  function handleMousedown(event: MouseEvent & { currentTarget: EventTarget & HTMLDivElement }) {
    consumer_onmousedown?.(event);

    if (event.defaultPrevented) return;
    if (event.button === 0) event.preventDefault();
  }

  function handleClick(event: MouseEvent & { currentTarget: EventTarget & HTMLDivElement }) {
    consumer_onclick?.(event);

    if (event.defaultPrevented) return;

    event.stopPropagation();
    void context.select(item, index);
  }

  function handleKeydown(event: KeyboardEvent & { currentTarget: EventTarget & HTMLDivElement }) {
    consumer_onkeydown?.(event);

    if (event.defaultPrevented) return;
    if (event.key !== "Enter" && event.key !== " ") return;

    event.preventDefault();
    event.stopPropagation();
    void context.select(item, index);
  }
</script>

<div
  {...props}
  id={context.getOptionId(index)}
  role="option"
  aria-selected={isSelected ?? is_active}
  aria-disabled={is_disabled ? "true" : undefined}
  tabindex="-1"
  data-autocomplete-option
  data-active={is_active ? "" : undefined}
  class={merge(
    "tg-touch-row flex min-h-9 w-full items-center rounded-md px-3 py-2 text-left text-sm outline-hidden",
    is_disabled ? "cursor-not-allowed text-gray-500" : "cursor-pointer text-gray-1000",
    classes
  )}
  onpointermove={handlePointermove}
  onmousedown={handleMousedown}
  onclick={handleClick}
  onkeydown={handleKeydown}
>
  {@render children()}
</div>
