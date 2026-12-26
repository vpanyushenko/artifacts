<script lang="ts">
  import type { Snippet } from "svelte";
  import { tick, untrack } from "svelte";
  import { merge } from "../../utils/css.js";
  import { initActiveContext } from "./context.svelte.js";

  type Props = {
    id?: string;
    isOpen?: boolean;
    children: Snippet;
    footer?: Snippet;
    class?: string;
  };

  type HighlightBox = { top: number; left: number; width: number; height: number };
  type SelectionHighlight = { box: HighlightBox; is_shown: boolean };

  const EMPTY_BOX: HighlightBox = { top: 0, left: 0, width: 0, height: 0 };

  let { id, children, footer, class: classes = "" }: Props = $props();
  const generated_id = $props.id();
  let component_id = $derived(id ?? generated_id);

  const active_ctx = initActiveContext();

  let aside_element: HTMLElement | undefined = $state();

  // The selection never travels: the old one fades where it was while the new one fades in on its
  // item, so two highlights take turns.
  let selection_highlights: SelectionHighlight[] = $state([
    { box: { ...EMPTY_BOX }, is_shown: false },
    { box: { ...EMPTY_BOX }, is_shown: false }
  ]);
  let shown_selection_index = 0;
  let selected_item: HTMLElement | null = null;
  // Off until the first selection is placed, so a page opens with it in place rather than fading in.
  let is_selection_fading = $state(false);

  // The hover glides to the item under the pointer, as a menu's does, within the top or within the
  // footer; between them it moves without travelling.
  let hover_box: HighlightBox = $state({ ...EMPTY_BOX });
  let is_hover_shown = $state(false);
  let is_hover_gliding = $state(false);
  let hovered_item: HTMLElement | null = null;

  function isSameBox(a: HighlightBox, b: HighlightBox) {
    return a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height;
  }

  // Offsets rather than client rects, so the UI scale's zoom does not skew the box. They add up
  // through any positioned wrapper between the item and the sidebar.
  function measureItem(item: HTMLElement): HighlightBox {
    const box = { top: 0, left: 0, width: item.offsetWidth, height: item.offsetHeight };

    for (
      let node: Element | null = item;
      node instanceof HTMLElement && node !== aside_element;
      node = node.offsetParent
    ) {
      box.top += node.offsetTop;
      box.left += node.offsetLeft;
    }

    return box;
  }

  // A newly selected item swaps highlights; the same item moving (a resize, items mounting above
  // it) moves its highlight in place.
  function placeSelection(item: HTMLElement) {
    const box = measureItem(item);
    const shown = selection_highlights[shown_selection_index];
    const is_new_selection = item !== selected_item;

    selected_item = item;

    if (box.height === 0) {
      shown.is_shown = false;
      return;
    }

    if (shown.is_shown && isSameBox(box, shown.box)) return;

    if (is_new_selection && shown.is_shown) {
      shown_selection_index = 1 - shown_selection_index;
      shown.is_shown = false;
    }

    const next = selection_highlights[shown_selection_index];

    next.box = box;
    next.is_shown = true;

    if (is_selection_fading) return;

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        is_selection_fading = true;
      });
    });
  }

  function hideSelection() {
    selected_item = null;
    selection_highlights[shown_selection_index].is_shown = false;
  }

  // Keyboard focus on an item lights it as the hover does, as a menu's highlight shows where focus
  // is, so an item in a sidebar draws no ring of its own. Whichever of the keys and the pointer moved
  // last holds the light; the pointer leaving gives it back to the item focus is on.
  let focused_item: HTMLElement | null = null;
  let is_hover_from_focus = false;

  function hideHover() {
    hovered_item = null;
    is_hover_shown = false;
    is_hover_gliding = false;
    is_hover_from_focus = false;
  }

  function showHover(item: HTMLElement, area: Element) {
    if (item === hovered_item) return;

    const is_same_area =
      hovered_item !== null && hovered_item.closest("[data-tg-sidebar-area]") === area;

    hovered_item = item;
    is_hover_gliding = is_hover_shown && is_same_area;
    hover_box = measureItem(item);
    is_hover_shown = true;
  }

  // The top or the footer the pointer is in, by its height, so the sidebar's padding beside an item
  // still counts; null over the empty space between them.
  function findPointerArea(event: PointerEvent) {
    const target = event.target instanceof Element ? event.target : null;
    const area = target?.closest("[data-tg-sidebar-area]");

    if (area) return area;

    const areas = aside_element?.querySelectorAll(":scope > [data-tg-sidebar-area]");

    for (const candidate of Array.from(areas ?? [])) {
      const rect = candidate.getBoundingClientRect();

      if (event.clientY >= rect.top && event.clientY <= rect.bottom) return candidate;
    }

    return null;
  }

  // With no item for the pointer to light, the light goes back to the item keyboard focus is on, as
  // when the pointer leaves: an item in a sidebar draws no ring, so focus would otherwise go unseen.
  function releaseHover() {
    if (!lightFocusedItem()) hideHover();
  }

  function handlePointerMove(event: PointerEvent) {
    const area = findPointerArea(event);

    if (!area) return releaseHover();

    const target = event.target instanceof Element ? event.target : null;
    const item = target?.closest("[data-sidebar-item]");

    // A control of the sidebar's own that is no item (a search field, a button) takes the pointer
    // from the items, as leaving the sidebar does.
    const control = target?.closest(
      "button, a[href], input, select, textarea, [role='button'], [tabindex]:not([tabindex='-1'])"
    );

    if (!item && control && aside_element?.contains(control)) return releaseHover();

    const row = item instanceof HTMLElement ? item : findItemBeside(area, event);

    // A section's title, or the room around a section: the light goes back to the item keyboard
    // focus is on, as when the pointer leaves, so it never shows one item while Enter opens another.
    // With none, the hover stays on the last item.
    if (!row) {
      lightFocusedItem();
      return;
    }

    showHover(row, area);
    is_hover_from_focus = false;
  }

  // The few pixels between two items of one list count as the nearer one's, so a pointer running
  // down the items never sends the light off to the focused item and back as it crosses them.
  function findItemBeside(area: Element, event: PointerEvent) {
    let above: { item: Element; rect: DOMRect } | null = null;
    let below: { item: Element; rect: DOMRect } | null = null;

    for (const item of Array.from(area.querySelectorAll("[data-sidebar-item]"))) {
      const rect = item.getBoundingClientRect();

      if (rect.height === 0) continue;

      if (rect.bottom <= event.clientY) {
        above = { item, rect };
      } else if (rect.top >= event.clientY) {
        below = { item, rect };
        break;
      }
    }

    if (!above || !below || above.item.nextElementSibling !== below.item) return null;
    if (event.clientX < above.rect.left || event.clientX > above.rect.right) return null;

    const is_nearer_above = event.clientY - above.rect.bottom <= below.rect.top - event.clientY;
    const nearer = is_nearer_above ? above.item : below.item;

    return nearer instanceof HTMLElement ? nearer : null;
  }

  // A press lights its item as the hover does, and never shrinks it. A touch moves nothing before
  // it presses, so the press itself puts the hover there.
  function handlePointerDown(event: PointerEvent) {
    const target = event.target instanceof Element ? event.target : null;
    const item = target?.closest("[data-sidebar-item]");
    const area = target?.closest("[data-tg-sidebar-area]");

    if (!(item instanceof HTMLElement) || !area || event.button !== 0) return;

    showHover(item, area);
    is_hover_from_focus = false;
  }

  // Whether the light went to the item keyboard focus is on.
  function lightFocusedItem() {
    const area = focused_item?.closest("[data-tg-sidebar-area]");

    if (!focused_item || !area) return false;

    showHover(focused_item, area);
    is_hover_from_focus = true;

    return true;
  }

  function handlePointerLeave() {
    releaseHover();
  }

  // Scrolling moves the items under a still pointer; the next move places the hover again. Focus
  // scrolling its own item into view keeps the light it put there.
  function handleScroll() {
    if (!is_hover_from_focus) hideHover();
  }

  // A click's focus shows nothing, as its ring never did: only keyboard focus takes the light.
  function handleFocusIn(event: FocusEvent) {
    const target = event.target instanceof HTMLElement ? event.target : null;
    const item = target?.matches(":focus-visible") ? target.closest("[data-sidebar-item]") : null;

    focused_item = item instanceof HTMLElement ? item : null;

    if (!lightFocusedItem() && is_hover_from_focus) hideHover();
  }

  // Focus leaving the sidebar takes the light it placed with it; one the pointer placed stays. A
  // sidebar removed with focus inside hears this while Svelte takes it out, when writing state
  // throws, so the light goes once that is done, and only from a sidebar still on the page.
  function handleFocusOut(event: FocusEvent) {
    const aside = aside_element;
    const next = event.relatedTarget instanceof Node ? event.relatedTarget : null;

    if (next && aside?.contains(next)) return;

    focused_item = null;

    if (!is_hover_from_focus) return;

    tick().then(() => {
      if (aside?.isConnected && !focused_item && is_hover_from_focus) hideHover();
    });
  }

  $effect(() => {
    const aside = aside_element;

    if (!aside) return;

    aside.addEventListener("pointermove", handlePointerMove);
    aside.addEventListener("pointerleave", handlePointerLeave);
    aside.addEventListener("pointerdown", handlePointerDown);
    aside.addEventListener("scroll", handleScroll, { passive: true });
    aside.addEventListener("focusin", handleFocusIn);
    aside.addEventListener("focusout", handleFocusOut);

    return () => {
      aside.removeEventListener("pointermove", handlePointerMove);
      aside.removeEventListener("pointerleave", handlePointerLeave);
      aside.removeEventListener("pointerdown", handlePointerDown);
      aside.removeEventListener("scroll", handleScroll);
      aside.removeEventListener("focusin", handleFocusIn);
      aside.removeEventListener("focusout", handleFocusOut);
    };
  });

  // Items mounting or leaving above the active one move it too.
  $effect(() => {
    const item = active_ctx.active_item;

    void active_ctx.hrefs.length;

    untrack(() => {
      if (item) placeSelection(item);
      else hideSelection();
    });
  });

  // A resize (the sidebar opening, a font loading) moves the selection in place.
  $effect(() => {
    const item = active_ctx.active_item;

    if (!item) return;

    const observer = new ResizeObserver(() => placeSelection(item));

    observer.observe(item);
    return () => observer.disconnect();
  });
</script>

<aside
  bind:this={aside_element}
  class={merge(
    "relative isolate flex flex-1 flex-col gap-y-8 overflow-y-scroll overscroll-y-none bg-background-100 p-4",
    classes
  )}
  id={component_id}
>
  {#each selection_highlights as highlight, index (index)}
    <div
      aria-hidden="true"
      data-tg-sidebar-selection
      class={[
        "pointer-events-none absolute top-0 left-0 -z-10 rounded-md bg-gray-200",
        { "opacity-0": !highlight.is_shown, "is-fading": is_selection_fading }
      ]}
      style:translate="{highlight.box.left}px {highlight.box.top}px"
      style:width="{highlight.box.width}px"
      style:height="{highlight.box.height}px"
    ></div>
  {/each}
  <div
    aria-hidden="true"
    data-tg-sidebar-hover
    class={[
      "sidebar-hover pointer-events-none absolute top-0 left-0 -z-10 rounded-md bg-hover",
      {
        "opacity-0": !is_hover_shown,
        "is-gliding": is_hover_gliding
      }
    ]}
    style:translate="{hover_box.left}px {hover_box.top}px"
    style:width="{hover_box.width}px"
    style:height="{hover_box.height}px"
  ></div>

  <!-- Each area spaces its children by the sidebar's own gap, which a caller's class may set. -->
  <div class="sidebar-area flex flex-col" data-tg-sidebar-area>
    {@render children?.()}
  </div>
  {#if footer}
    <div class="sidebar-area mt-auto flex flex-col" data-tg-sidebar-area>
      {@render footer()}
    </div>
  {/if}
</aside>

<style>
  .sidebar-area {
    row-gap: inherit;
  }

  /* Fades stay under reduced motion. */
  .is-fading {
    transition: opacity var(--motion-duration-base) var(--motion-ease-out);
  }

  /* The hover fades on quick; gliding adds the glide on the snappy curve, which lands at once under
     reduced motion. */
  .sidebar-hover {
    transition-property: opacity;
    transition-duration: var(--motion-duration-quick);
    transition-timing-function: var(--motion-ease-out);
  }

  .sidebar-hover.is-gliding {
    transition-property: opacity, translate, width, height;
    transition-duration:
      var(--motion-duration-quick), var(--motion-glide-duration), var(--motion-glide-duration),
      var(--motion-glide-duration);
    transition-timing-function:
      var(--motion-ease-out), var(--motion-spring-snappy), var(--motion-spring-snappy),
      var(--motion-spring-snappy);
  }
</style>
