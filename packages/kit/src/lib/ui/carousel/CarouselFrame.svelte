<script lang="ts">
  import { merge } from "../../utils/css.js";
  import { getContext } from "./context.svelte.js";

  type Props = {
    title: string;
    src?: string;
    /** The page's own HTML, in place of `src`. */
    srcdoc?: string;
    /** As an iframe's; leave out allow-same-origin and the page is a preview until clicked. */
    sandbox?: string;
    class?: string;
  };

  let {
    title,
    src = undefined,
    srcdoc = undefined,
    sandbox = undefined,
    class: classes = ""
  }: Props = $props();

  const carousel = getContext();

  // A page this frame can reach takes the pointer from the start, and hands its sideways swipes and
  // ← → to the carousel whenever it cannot scroll sideways itself. One it cannot reach (another
  // origin, a sandbox) keeps every event to itself, so it starts as a preview the swipe passes over,
  // and a click hands it the pointer until the pointer leaves it.
  let is_reachable = $state(false);
  let is_in_use = $state(false);

  function readScroller(page: Document) {
    return page.scrollingElement ?? page.documentElement;
  }

  function canScrollSideways(page: Document, toward: number) {
    const scroller = readScroller(page);

    if (scroller.scrollWidth <= scroller.clientWidth + 1) return false;

    return toward > 0
      ? scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 1
      : scroller.scrollLeft > 0;
  }

  function isTakingArrows(target: EventTarget | null) {
    const element = target as HTMLElement | null;

    return Boolean(
      element?.isContentEditable ||
      element?.closest?.("input, textarea, select, video, audio, [role='slider']")
    );
  }

  function connect(frame: HTMLIFrameElement) {
    let release = () => {};

    function hookPage() {
      release();

      let page: Document | null = null;

      try {
        page = frame.contentDocument;
      } catch {
        page = null;
      }

      const view = frame.contentWindow;

      is_reachable = Boolean(page && view);

      if (!page || !view) return;

      const reached_page = page;

      function onwheel(event: WheelEvent) {
        if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
        if (canScrollSideways(reached_page, event.deltaX)) return;

        carousel.swipe(event);
      }

      function onkeydown(event: KeyboardEvent) {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        if (event.altKey || event.metaKey || event.ctrlKey || event.defaultPrevented) return;
        if (isTakingArrows(event.target)) return;

        const step = event.key === "ArrowLeft" ? -1 : 1;

        if (canScrollSideways(reached_page, step)) return;

        event.preventDefault();
        carousel.move(step);
      }

      view.addEventListener("wheel", onwheel, { passive: false });
      view.addEventListener("keydown", onkeydown);

      release = () => {
        view.removeEventListener("wheel", onwheel);
        view.removeEventListener("keydown", onkeydown);
      };
    }

    frame.addEventListener("load", hookPage);
    hookPage();

    return () => {
      frame.removeEventListener("load", hookPage);
      release();
    };
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class={merge("relative h-full w-full", classes)}
  onmouseleave={() => (is_in_use = false)}
  data-tg-carousel-frame
>
  <iframe
    {title}
    {src}
    {srcdoc}
    {sandbox}
    class={["h-full w-full bg-white", is_reachable || is_in_use ? "" : "pointer-events-none"]}
    {@attach connect}
  ></iframe>
  {#if !is_reachable && !is_in_use}
    <button
      type="button"
      class="group absolute inset-0 flex items-start justify-center pt-4"
      aria-label="Use the page"
      onclick={() => (is_in_use = true)}
    >
      <span
        class="rounded-full bg-background-100 px-3 py-1 text-xs font-medium text-gray-1000 opacity-0 shadow-md ring-1 ring-gray-alpha-400 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
      >
        Click to use the page
      </span>
    </button>
  {/if}
</div>
