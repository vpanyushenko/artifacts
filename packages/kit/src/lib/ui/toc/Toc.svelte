<script lang="ts">
  import { merge } from "../../utils/css.js";

  /**
   * Table of contents with scroll-spy. On mount it indexes the headings inside `target` (which must
   * carry `id`s), renders the entries, and highlights the one you are currently reading as you
   * scroll.
   */
  type Props = {
    /** CSS selector of the container whose headings to index. Default `"article"`. */
    target?: string;
    /** Heading levels to include. Default `["h2", "h3"]`. */
    levels?: ("h1" | "h2" | "h3" | "h4")[];
    /** Heading shown above the list. Pass `""` to hide it. Default `"On this page"`. */
    label?: string;
    /** Pixels to offset the scroll target + active detection for a fixed header. Default `96`. */
    offset?: number;
    /**
     * `"list"` (default) is an always-visible labeled list; `"rail"` is compact ticks that expand
     * to the labeled list on hover.
     */
    variant?: "list" | "rail";
    /** Change this (e.g. the current pathname) to force a re-scan when the target's content changes. */
    deps?: unknown;
    class?: string;
  };

  let {
    target = "article",
    levels = ["h2", "h3"],
    label = "On this page",
    offset = 96,
    variant = "list",
    deps = undefined,
    class: classes = ""
  }: Props = $props();

  type Heading = { id: string; text: string; level: number };

  let headings: Heading[] = $state([]);
  let active_id = $state("");

  let nodes: { id: string; el: Element }[] = [];
  let frame = 0;

  function measure() {
    if (!nodes.length) return;

    // Active heading = the last one whose top has crossed the offset line. For the
    // final sections to become active, the page needs scroll runway below the last
    // heading (a footer, or bottom padding) so it can reach the line.
    let current = nodes[0].id;

    for (const node of nodes) {
      if (node.el.getBoundingClientRect().top - offset <= 1) current = node.id;
      else break;
    }

    active_id = current;
  }

  function onScroll() {
    if (frame) return;

    frame = requestAnimationFrame(() => {
      frame = 0;
      measure();
    });
  }

  function scan() {
    const container = document.querySelector(target);

    if (!container) {
      headings = [];
      nodes = [];
      return;
    }

    const found: Heading[] = [];
    const els: { id: string; el: Element }[] = [];

    for (const el of Array.from(container.querySelectorAll(levels.join(", ")))) {
      if (!el.id) continue;

      found.push({
        id: el.id,
        text: (el.textContent || "").trim(),
        level: Number(el.tagName.slice(1))
      });

      els.push({ id: el.id, el });
    }

    headings = found;
    nodes = els;
    active_id = found[0]?.id ?? "";
    measure();
  }

  function scrollToHeading(event: MouseEvent, id: string) {
    event.preventDefault();

    const el = document.getElementById(id);

    if (!el) return;

    window.scrollTo({
      top: el.getBoundingClientRect().top + window.scrollY - offset,
      behavior: "smooth"
    });

    history.replaceState(null, "", `#${id}`);
    active_id = id;
  }

  $effect(() => {
    // Reading `deps` registers it so a change (e.g. SPA navigation) re-runs the scan.
    void deps;
    scan();
  });

  $effect(() => {
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);

      if (frame) cancelAnimationFrame(frame);
    };
  });
</script>

{#snippet entries()}
  {#if label}
    <p class="mb-3 text-xs font-medium tracking-wide text-gray-600 uppercase">{label}</p>
  {/if}
  <ul class="border-l border-gray-alpha-300">
    {#each headings as heading (heading.id)}
      <li>
        <a
          href={`#${heading.id}`}
          aria-current={active_id === heading.id ? "location" : undefined}
          onclick={(event) => scrollToHeading(event, heading.id)}
          class={merge(
            "-ml-px block rounded-r-md border-l py-1 transition-colors focus-visible:ring-focus focus-visible:ring-primary focus-visible:outline-hidden focus-visible:ring-inset",
            heading.level >= 3 ? "pl-6" : "pl-3",
            active_id === heading.id
              ? "border-primary text-primary"
              : "border-transparent text-gray-600 hover:text-gray-1000"
          )}
        >
          {heading.text}
        </a>
      </li>
    {/each}
  </ul>
{/snippet}

{#if headings.length}
  {#if variant === "rail"}
    <!-- Full-width wrapper only pins the rail to the right. The inner <nav> is the
         hover `group` and shrinks to the ticks (flex item), so the panel opens when
         the cursor is over the rail itself, never over the surrounding column.

         Keyboard focus opens it via `:focus-visible`, not `:focus-within`. Clicking an
         entry leaves that anchor focused, and `:focus-within` kept the panel pinned open
         after the cursor had left; `:focus-visible` does not match a mouse click, so the
         panel closes on mouse-out while still opening for tab navigation. -->
    <div class={merge("flex justify-end", classes)}>
      <nav aria-label="Table of contents" class="group relative">
        <!-- Collapsed ticks. One per heading; length by level, active tick emphasized. -->
        <ul
          aria-hidden="true"
          class="flex w-8 flex-col items-end gap-2 py-1 transition-opacity duration-[var(--motion-duration-base)] group-hover:opacity-0 group-has-focus-visible:opacity-0"
        >
          {#each headings as heading (heading.id)}
            <li
              class={merge(
                "h-[3px] rounded-full transition-all duration-[var(--motion-duration-base)] ease-[var(--motion-ease-out)] motion-reduce:transition-none",
                heading.level >= 3 ? "w-4" : "w-6",
                active_id === heading.id ? "w-8 bg-primary" : "bg-gray-alpha-400"
              )}
            ></li>
          {/each}
        </ul>

        <!-- Expanded panel: fades, scales, and slides in from the rail's top-right corner. -->
        <div
          class="pointer-events-none absolute top-0 right-0 max-h-[calc(100dvh-8rem)] w-max max-w-[16rem] origin-top-right translate-x-2 scale-95 overflow-y-auto rounded-lg bg-background-100 p-4 text-sm opacity-0 shadow-lg ring-1 ring-gray-alpha-300 transition duration-[var(--motion-duration-base)] ease-[var(--motion-ease-out)] group-hover:pointer-events-auto group-hover:translate-x-0 group-hover:scale-100 group-hover:opacity-100 motion-reduce:translate-x-0 motion-reduce:scale-100 group-has-focus-visible:pointer-events-auto group-has-focus-visible:translate-x-0 group-has-focus-visible:scale-100 group-has-focus-visible:opacity-100"
        >
          {@render entries()}
        </div>
      </nav>
    </div>
  {:else}
    <nav
      aria-label="Table of contents"
      class={merge("max-h-[calc(100dvh-8rem)] overflow-y-auto text-sm", classes)}
    >
      {@render entries()}
    </nav>
  {/if}
{/if}
