<script lang="ts">
  import { untrack } from "svelte";
  import { app, Toast } from "../../index.js";
  import { initContext } from "./context.svelte.js";

  type Props = {
    /**
     * Every toast's tone, where a toast sets none of its own: `surface`, the page's, or `frame`,
     * the color the app's frame wears (its sidebar, its window's edge), which stands off a dark
     * page.
     */
    tone?: "surface" | "frame";
  };

  let { tone = "surface" }: Props = $props();

  let expanded = $state(false);
  let visible_toasts = $derived(app.toasts.slice(0, 3));
  let top_toasts = $derived(visible_toasts.filter((toast) => toast.layout !== "bottom"));
  let bottom_toasts = $derived(
    visible_toasts.filter((toast) => toast.layout === "bottom").reverse()
  );
  // Nearest the screen edge first, the order a stack opens in.
  let bottom_stack_order = $derived([...bottom_toasts].reverse());
  let collapse_timeout: ReturnType<typeof setTimeout> | undefined;

  // Every card stays in the stack's one grid cell and opening the stack only moves it by transform,
  // so each card slides straight down to its place. Opening it by giving the cards their own grid
  // rows jumped them there at once, and only their widths and sideways peek offsets animated.
  let heights = $state<Record<string, number>>({});

  const context = initContext({ expanded: false, tone: untrack(() => tone) });

  $effect(() => {
    context.tone = tone;
  });

  function resolveToastType(type: unknown) {
    if (type === "success" || type === "warning" || type === "error") return type;

    return "default";
  }

  function sumHeights(toasts: { id: string }[]) {
    return toasts.reduce((total, toast) => total + (heights[toast.id] ?? 0), 0);
  }

  /**
   * How far a closed stack's card sits from its edge: lined up with the front card's far edge and
   * 0.5rem past it per step, so a card shorter than the front one still peeks out.
   */
  function resolvePeekOffset(toasts: { id: string }[], stack_index: number) {
    const front_px = heights[toasts[0]?.id] ?? 0;
    const own_px = heights[toasts[stack_index]?.id] ?? 0;

    return `calc(${front_px - own_px}px + ${stack_index} * 0.5rem)`;
  }

  /** How far an open stack's card sits from its edge: the cards before it, a 0.5rem gap after each. */
  function resolveOpenOffset(toasts: { id: string }[], stack_index: number) {
    return `calc(${sumHeights(toasts.slice(0, stack_index))}px + ${stack_index} * 0.5rem)`;
  }

  /** An open stack's height, so the pointer stays over it in the gaps between cards. */
  function resolveOpenHeight(toasts: { id: string }[]) {
    if (!expanded) return undefined;

    return `calc(${sumHeights(toasts)}px + ${toasts.length - 1} * 0.5rem)`;
  }

  function expandStack() {
    clearTimeout(collapse_timeout);
    collapse_timeout = undefined;
    expanded = true;
    context.expanded = true;
  }

  function collapseStack() {
    clearTimeout(collapse_timeout);
    collapse_timeout = setTimeout(() => {
      expanded = false;
      context.expanded = false;
      collapse_timeout = undefined;
    }, 100);
  }
</script>

<div role="presentation" class="pointer-events-none fixed inset-0 z-50">
  {#if top_toasts.length > 0}
    <div
      role="presentation"
      data-toast-stack="top"
      data-expanded={expanded}
      class={["toast-stack top", expanded && "expanded"]}
      style:height={resolveOpenHeight(top_toasts)}
      onmouseenter={expandStack}
      onmouseleave={collapseStack}
    >
      {#each top_toasts as toast, index (toast.id)}
        <span
          data-toast-item
          data-stack-index={index}
          class={["toast-item", index === 0 && "one", index === 1 && "two", index === 2 && "three"]}
          style:--toast-peek-offset={resolvePeekOffset(top_toasts, index)}
          style:--toast-open-offset={resolveOpenOffset(top_toasts, index)}
          bind:offsetHeight={heights[toast.id]}
        >
          <Toast
            {...toast}
            caption={toast.caption ?? undefined}
            type={resolveToastType(toast.type)}
            layout="top"
            class={!expanded && index > 0 ? "truncate" : ""}
          />
        </span>
      {/each}
    </div>
  {/if}

  {#if bottom_toasts.length > 0}
    <div
      role="presentation"
      data-toast-stack="bottom"
      data-expanded={expanded}
      class={["toast-stack bottom", expanded && "expanded"]}
      style:height={resolveOpenHeight(bottom_stack_order)}
      onmouseenter={expandStack}
      onmouseleave={collapseStack}
    >
      {#each bottom_toasts as toast, index (toast.id)}
        <span
          data-toast-item
          data-stack-index={bottom_toasts.length - index - 1}
          class={[
            "toast-item",
            bottom_toasts.length - index === 1 && "one",
            bottom_toasts.length - index === 2 && "two",
            bottom_toasts.length - index === 3 && "three"
          ]}
          style:--toast-peek-offset={resolvePeekOffset(
            bottom_stack_order,
            bottom_toasts.length - index - 1
          )}
          style:--toast-open-offset={resolveOpenOffset(
            bottom_stack_order,
            bottom_toasts.length - index - 1
          )}
          bind:offsetHeight={heights[toast.id]}
        >
          <Toast
            {...toast}
            caption={toast.caption ?? undefined}
            type={resolveToastType(toast.type)}
            layout="bottom"
            class={!expanded && bottom_toasts.length - index > 1 ? "truncate" : ""}
          />
        </span>
      {/each}
    </div>
  {/if}
</div>

<style>
  .toast-stack {
    pointer-events: auto;
    position: fixed;
    right: 0.5rem;
    display: grid;
    width: 26rem;
  }

  .toast-stack.top {
    top: 1rem;
  }

  .toast-stack.bottom {
    bottom: 1rem;
  }

  .toast-item {
    position: relative;
    grid-row: 1;
    grid-column: 1;
    width: 26rem;
    transition-duration: var(--motion-spring-smooth-duration);
    transition-property: transform;
    transition-timing-function: var(--motion-spring-smooth);
  }

  .toast-stack.top .toast-item {
    align-self: start;
    transform-origin: bottom;
  }

  .toast-stack.bottom .toast-item {
    align-self: end;
    transform-origin: top;
  }

  .toast-item.one {
    z-index: 50;
  }

  .toast-item.two {
    z-index: 49;
  }

  .toast-item.three {
    z-index: 48;
  }

  /*
   * A closed stack peeks each card behind the front one 0.5rem past the front card's far edge, a
   * step smaller. Shrinking them evenly from that edge, rather than narrowing them toward one side,
   * leaves opening the stack nothing to do but slide them down.
   */
  .toast-stack:not(.expanded).top .toast-item.two {
    transform: translateY(var(--toast-peek-offset)) scale(calc(25 / 26));
  }

  .toast-stack:not(.expanded).top .toast-item.three {
    transform: translateY(var(--toast-peek-offset)) scale(calc(24 / 26));
  }

  .toast-stack:not(.expanded).bottom .toast-item.two {
    transform: translateY(calc(-1 * var(--toast-peek-offset))) scale(calc(25 / 26));
  }

  .toast-stack:not(.expanded).bottom .toast-item.three {
    transform: translateY(calc(-1 * var(--toast-peek-offset))) scale(calc(24 / 26));
  }

  .toast-stack.expanded.top .toast-item {
    transform: translateY(var(--toast-open-offset)) scale(1);
  }

  .toast-stack.expanded.bottom .toast-item {
    transform: translateY(calc(-1 * var(--toast-open-offset))) scale(1);
  }

  .toast-stack.expanded .toast-item {
    transition-duration: var(--motion-spring-snappy-duration);
    transition-timing-function: var(--motion-spring-snappy);
  }

  /*
   * Below the sm breakpoint a stack pinned 26rem wide to the right starts off the left edge of a
   * 390px phone and cuts off each toast's leading text, so the stack spans the viewport between two
   * gutters and every card fills it.
   */
  @media (max-width: 639px) {
    .toast-stack {
      left: 0.5rem;
      right: 0.5rem;
      width: auto;
    }

    .toast-item {
      width: 100%;
    }
  }
</style>
