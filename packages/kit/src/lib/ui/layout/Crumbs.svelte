<script lang="ts">
  import { ArrowUpDown, ChevronRight } from "@lucide/svelte";
  import { onDestroy } from "svelte";
  import type { Snippet } from "svelte";
  import type { Attachment } from "svelte/attachments";
  import { SvelteMap, SvelteSet } from "svelte/reactivity";
  import {
    app,
    DropdownPopover,
    DropdownWrapper,
    KeyboardShortcut,
    Menu,
    Spinner,
    toggleDropdown,
    Tooltip,
    TooltipPopover,
    TooltipWrapper
  } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { motionFly } from "../../utils/motion.js";
  import { initCrumbsContext } from "./crumbs-context.svelte.js";
  import type { CrumbConfig } from "./crumbs-context.svelte.js";
  import { planCrumbTrailWithLeaf, readCrumbFloorLabel } from "./crumbs-plan.js";

  type Props = {
    collapse?: "start" | "middle" | "end";
    pinRoot?: boolean;
    currentHref?: string;
    mobile?: boolean;
    class?: string;
    children?: Snippet;
  };

  let {
    collapse = "start",
    pinRoot = true,
    currentHref,
    mobile,
    class: classes = "",
    children
  }: Props = $props();

  const componentId = $props.id();
  const overflowId = `${componentId}-crumb-overflow`;

  const dropdownTriggers: Map<string, HTMLButtonElement> = new SvelteMap();

  /**
   * Keep stable references to crumb switcher triggers so an external `showDropdown(id)` call can
   * move focus to the real control without querying or programmatically clicking the DOM.
   */
  function registerDropdownTrigger(id: string): Attachment<HTMLButtonElement> {
    return (node) => {
      dropdownTriggers.set(id, node);
      return () => dropdownTriggers.delete(id);
    };
  }

  $effect(() => {
    const dropdownId = app.dropdownId;

    if (!dropdownId) return;

    const trigger = dropdownTriggers.get(dropdownId);

    if (!trigger) return;

    trigger.focus();
  });

  // A switcher's DropdownPopover keeps painting for its ~200ms fly outro after `app.dropdownId`
  // clears. Track the just-closed id and keep its tooltip suppressed through that window so the
  // reappearing hint and the closing menu don't briefly stack below the ⇅ trigger.
  const MENU_OUTRO_MS = 250;
  let previous_dropdown_id = "";
  // Reactive membership drives the tooltip gate; the plain Map holds each id's outro timer so a
  // second switcher closing within the window doesn't clobber the first's suppression. The effect
  // never reads the reactive set (only add/delete), so there is no write-read feedback loop.
  const closing_dropdown_ids = new SvelteSet();
  const closing_dropdown_timers: Map<string, ReturnType<typeof setTimeout>> = new Map();

  $effect(() => {
    const current = app.dropdownId ?? "";

    if (previous_dropdown_id && previous_dropdown_id !== current) {
      const just_closed = previous_dropdown_id;
      const existing = closing_dropdown_timers.get(just_closed);

      if (existing) clearTimeout(existing);

      closing_dropdown_ids.add(just_closed);
      closing_dropdown_timers.set(
        just_closed,
        setTimeout(() => {
          closing_dropdown_ids.delete(just_closed);
          closing_dropdown_timers.delete(just_closed);
        }, MENU_OUTRO_MS)
      );
    }

    previous_dropdown_id = current;
  });

  onDestroy(() => {
    for (const timer of closing_dropdown_timers.values()) clearTimeout(timer);
  });

  let registry: CrumbConfig[] = $state([]);

  initCrumbsContext({
    register(config) {
      if (!registry.some((c) => c.id === config.id)) registry.push(config);
    },
    update(id, patch) {
      const c = registry.find((x) => x.id === id);

      if (c) Object.assign(c, patch);
    },
    unregister(id) {
      registry = registry.filter((c) => c.id !== id);
    }
  });

  let containerWidth = $state(0);
  let ellipsisWidth = $state(44);
  let chevronWidth = $state(20);
  let measured: Record<string, number> = $state({});
  // Each crumb cut after the first word of its label, which the last crumb keeps.
  let floors: Record<string, number> = $state({});
  // Each visible crumb's width as laid out, which for the last crumb is what it truncated to.
  let rendered: Record<string, number> = $state({});

  const sorted = $derived([...registry].sort((a, b) => a.order - b.order));
  const ancestors = $derived(sorted.filter((c) => !c.current));
  const explicitLeaf = $derived(sorted.find((c) => c.current));

  // Single-leaf rule: an explicit `current` crumb wins; otherwise fall back to the page title.
  const defaultLeaf: CrumbConfig | null = $derived(
    !explicitLeaf && app.title
      ? {
          id: "__leaf__",
          order: Number.MAX_SAFE_INTEGER,
          label: app.title,
          collapse: "never",
          current: true,
          isLoading: false,
          href: currentHref
        }
      : null
  );

  const leaf = $derived(explicitLeaf ?? defaultLeaf);
  const showLeaf = $derived(Boolean(leaf) && app.isHeaderHidden);
  const trail = $derived(showLeaf && leaf ? [...ancestors, leaf] : ancestors);

  // Every width the plan reads comes from a ResizeObserver, once the browser has laid the row out
  // anyway: bind:clientWidth would also read it as it mounts, forcing a layout of the page drawn so
  // far, on every first paint.
  function observeWidth(onwidth: (width: number, element: HTMLElement) => void) {
    return (element: HTMLElement) => {
      const observer = new ResizeObserver(() => onwidth(element.clientWidth, element));

      observer.observe(element);

      return () => observer.disconnect();
    };
  }

  // Whether the trail as drawn runs past its row, or cuts a label short: only then does it need a
  // plan, and so the hidden row that measures each crumb whole and cut. Once crowded it keeps
  // measuring, so it knows when there is room to unfold again.
  let isCrowded = $state(false);

  function isTrailCrowded(row: HTMLElement) {
    if (row.scrollWidth > row.clientWidth + 1) return true;

    return Array.from(row.querySelectorAll(".truncate")).some(
      (label) => label.scrollWidth > label.clientWidth + 1
    );
  }

  const isMeasuring = $derived(isCrowded || showLeaf);

  // The leaf and its chevron fly up as the page header scrolls under. Every other crumb is simply
  // there, with nothing to time, so drawing one reads no style (each read forces a recalc and a
  // layout of the page drawn so far).
  function flyLeafIn(node: Element, is_leaf: boolean) {
    return is_leaf ? motionFly(node, { duration: "quick", y: 10 }) : { duration: 0 };
  }

  // A trail drawn as a phone's or a desktop's whatever the window, such as a preview of either,
  // sets `mobile`; every other trail follows the shell.
  const isMobile = $derived(mobile ?? app.isMobile);

  function iconOnly(c: CrumbConfig) {
    return isMobile && c.collapse === "mobile" && Boolean(c.iconUrl || c.icon);
  }

  const plan = $derived(
    planCrumbTrailWithLeaf({
      ancestors,
      leaf: showLeaf && leaf ? leaf : null,
      leafRenderedWidth: showLeaf && leaf ? rendered[leaf.id] : undefined,
      widths: measured,
      floors,
      containerWidth,
      chevronWidth,
      ellipsisWidth,
      collapse,
      pinRoot
    })
  );

  // Where the page title's leaf stands once it joins the trail: laid out unseen while it's measured,
  // then shown or left out. Drawn on the trail, so whatever reads its layout (a test, a style) can
  // tell a trail still settling from one that has.
  const leafState = $derived.by(() => {
    if (!showLeaf || !leaf) return undefined;

    if (plan.isLeafPending) return "pending";

    const isShown = plan.visible.some(
      (item) => item.type === "crumb" && item.config.id === leaf.id
    );

    return isShown ? "shown" : "dropped";
  });

  // A dropped leaf keeps its last laid-out width, so it stays dropped until it leaves the trail;
  // forgetting it there makes the next appearance lay the leaf out again before deciding.
  $effect(() => {
    if (!showLeaf && leaf) delete rendered[leaf.id];
  });
</script>

<div
  class={merge("tg-touch-crumbs flex min-w-0 flex-1 items-center overflow-hidden", classes)}
  data-tg-crumbs-trail
  data-leaf={leafState}
  {@attach observeWidth((width, element) => {
    containerWidth = width;

    if (isTrailCrowded(element)) isCrowded = true;
  })}
>
  {#each plan.visible as item, i (item.type === "crumb" ? item.config.id : "ellipsis")}
    {const isLeaf = $derived(item.type === "crumb" && item.config.current)}
    <!-- A leaf not yet measured takes its space unseen (see planCrumbTrailWithLeaf). -->
    <div class="contents" class:invisible={isLeaf && plan.isLeafPending}>
      {#if i > 0}
        {@render chevron(isLeaf)}
      {/if}
      {#if item.type === "ellipsis"}
        {@render overflow()}
      {:else}
        {@render crumb(item.config, i === plan.visible.length - 1)}
      {/if}
    </div>
  {/each}
</div>

<!-- Children only register into the context; the trail above renders from those configs. -->
{@render children?.()}

<!-- Hidden measurement row: same content, laid out (for natural widths) but invisible + out of flow.
     Only once the trail needs a plan: a row that fits as drawn lays out nothing more. It lies in a
     box of no size that clips it, so however long the trail it never widens the page: a trail in a
     box that isn't positioned would otherwise run it past the window, which a phone zooms out to
     show. -->
{#if isMeasuring}
  <div
    class="pointer-events-none invisible absolute -z-10 h-0 w-0 overflow-hidden"
    aria-hidden="true"
  >
    <div class="flex w-max items-center">
      <span
        {@attach observeWidth((width) => (ellipsisWidth = width))}
        class="flex items-center px-2 py-1"
      >
        <span class="text-lg leading-none">…</span>
      </span>
      <span {@attach observeWidth((width) => (chevronWidth = width))} class="h-5 w-5 shrink-0"
      ></span>
      {#each trail as c (c.id)}
        <span {@attach observeWidth((width) => (measured[c.id] = width))} class="flex items-center">
          {@render measure(c, c.label)}
        </span>
        <span {@attach observeWidth((width) => (floors[c.id] = width))} class="flex items-center">
          {@render measure(c, readCrumbFloorLabel(c.label))}
        </span>
      {/each}
    </div>
  </div>
{/if}

{#snippet measure(config: CrumbConfig, label: string)}
  <span class="flex items-center gap-1.5 px-2 py-1">{@render content(config, label)}</span>
  {#if config.badge && !iconOnly(config)}<span class="shrink-0">{@render config.badge()}</span>{/if}
  {#if config.dropdown}
    <span class="flex items-center px-1.5 py-1"><ArrowUpDown class="h-4 w-4" /></span>
  {/if}
{/snippet}

{#snippet chevron(animate: boolean)}
  <!-- Flies up together with the leaf it precedes (as the page header scrolls under); a 0ms
       transition on non-leaf chevrons keeps folding/resize from animating.
       `in:` only, never `transition:` -- see the note on the crumb snippet below. -->
  <div class="h-5 w-5 shrink-0" in:flyLeafIn|global={animate}>
    <ChevronRight class="h-full w-full stroke-gray-600 stroke-1" />
  </div>
{/snippet}

{#snippet content(config: CrumbConfig, label: string)}
  {#if config.isLoading}
    <span class="flex h-5 w-5 shrink-0 items-center justify-center">
      <Spinner class="h-4 w-4" />
    </span>
  {:else if config.iconUrl}
    <img src={config.iconUrl} alt="" class="h-5 w-5 shrink-0 rounded-md object-cover" />
  {:else if config.icon}
    <span class="flex shrink-0 items-center">{@render config.icon()}</span>
  {/if}
  {#if !iconOnly(config)}
    <!-- text-sm/leading-5 explicit: the Tooltip wrapper sets line-height:0, and truncate would
         otherwise inherit it and collapse the text to a zero-height (invisible) line box. -->
    <span class="min-w-0 truncate text-sm leading-5">{label}</span>
  {/if}
{/snippet}

{#snippet crumb(config: CrumbConfig, isLast: boolean)}
  <!-- The crumb links to its destination (or is inert when loading or current without one); a `dropdown` renders as a
       separate ⇅ switcher beside it, matching the app's team/project pickers (crumb navigates,
       ⇅ switches). Loading = spinner icon + muted, non-interactive label.
       Only the LAST crumb shrinks/truncates; the rest stay full-width (shrink-0) so short ancestors
       like "Home" don't ellipsize or collide with their chevron. -->
  {const inert = $derived(config.isLoading || (config.current && !config.href))}
  {const dropdownId = $derived(config.dropdownId ?? `crumb-dd-${config.id}`)}
  <!-- `in:` only, deliberately not `transition:`. An outro keeps the node in the DOM until it
       finishes, and this trail churns hard: scrolling near the header threshold flips
       app.isHeaderHidden, which adds and removes the leaf, which re-folds the whole plan. An
       interrupted outro strands a node — that is how a `…` survived after its plan entry was gone,
       showing an ellipsis whose dropdown was empty because plan.folded had correctly become []. The
       animation here is an entrance affordance (the leaf flying up as the header scrolls under);
       nothing about it needs an exit, and the exit is what breaks correctness. -->
  <div
    class="tg-touch-tight flex items-center {isLast ? 'min-w-0' : 'shrink-0'}"
    {@attach observeWidth((width, element) => {
      rendered[config.id] = width;

      const row = element.closest<HTMLElement>("[data-tg-crumbs-trail]");

      if (row && isTrailCrowded(row)) isCrowded = true;
    })}
    in:flyLeafIn|global={Boolean(config.current)}
  >
    <Tooltip label={iconOnly(config) ? config.label : ""} placement="bottom" class="min-w-0">
      {#if inert}
        <!-- Uniform with ancestors (same foreground, no emphasis); an inert `current` is conveyed
             by aria-current rather than color. Loading dims to a muted tone. -->
        <span
          class="flex min-w-0 items-center gap-1.5 px-2 py-1 text-sm leading-5 {config.isLoading
            ? 'text-gray-500'
            : 'text-gray-1000'}"
          aria-current={config.current ? "page" : undefined}
        >
          {@render content(config, config.label)}
        </span>
      {:else}
        <a
          href={config.href ?? "#"}
          aria-current={config.current ? "page" : undefined}
          aria-label={iconOnly(config) ? config.label : undefined}
          class="tg-touch-target flex min-w-0 items-center gap-1.5 rounded-md px-2 py-1 text-sm leading-5 text-gray-1000 hover:bg-hover focus-visible:ring-focus focus-visible:ring-primary focus-visible:outline-hidden focus-visible:ring-inset"
        >
          {@render content(config, config.label)}
        </a>
      {/if}
    </Tooltip>

    {#if config.badge && !iconOnly(config)}<span class="shrink-0">{@render config.badge()}</span
      >{/if}

    {#if config.dropdown}
      {const switchName = $derived(config.switchLabel ?? config.label)}
      {#key dropdownId}
        <DropdownWrapper id={dropdownId}>
          <TooltipWrapper placement="bottom" warmUp>
            <button
              {@attach registerDropdownTrigger(dropdownId)}
              type="button"
              class="tg-touch-target flex shrink-0 items-center rounded-md px-1.5 py-1 text-gray-600 hover:bg-hover focus-visible:ring-focus focus-visible:ring-primary focus-visible:outline-hidden focus-visible:ring-inset"
              aria-label={`Switch ${switchName}`}
              aria-haspopup="menu"
              aria-expanded={app.dropdownId === dropdownId}
              onclick={() => toggleDropdown(dropdownId)}
            >
              <ArrowUpDown class="h-4 w-4" />
            </button>
            <!-- Suppress the hint while this switcher's menu is open (and through its close outro)
                 so the tip and the menu don't both paint below the ⇅ trigger. -->
            {#if app.dropdownId !== dropdownId && !closing_dropdown_ids.has(dropdownId)}
              <TooltipPopover placement="bottom">
                <span class="flex items-center gap-2 whitespace-nowrap">
                  <span>Switch {switchName}</span>
                  {#if config.switchShortcut}
                    <KeyboardShortcut
                      keys={config.switchShortcut}
                      size="small"
                      hideOnTouch={false}
                    />
                  {/if}
                </span>
              </TooltipPopover>
            {/if}
          </TooltipWrapper>
          <DropdownPopover role="presentation" verticalAlign="bottom">
            <Menu aria-label={`Switch ${switchName}`}>
              {@render config.dropdown?.()}
            </Menu>
          </DropdownPopover>
        </DropdownWrapper>
      {/key}
    {/if}
  </div>
{/snippet}

{#snippet overflowContent(config: CrumbConfig)}
  {#if config.isLoading}
    <span class="flex h-4 w-4 shrink-0 items-center justify-center">
      <Spinner class="h-4 w-4" />
    </span>
  {:else if config.iconUrl}
    <img src={config.iconUrl} alt="" class="h-4 w-4 shrink-0 rounded-sm object-cover" />
  {:else if config.icon}
    <span class="flex shrink-0 items-center">{@render config.icon()}</span>
  {/if}
  <span class="text-sm leading-5 whitespace-nowrap">{config.label}</span>
{/snippet}

{#snippet overflow()}
  <DropdownWrapper id={overflowId}>
    <button
      type="button"
      class="tg-touch-target flex shrink-0 items-center rounded-md px-2 py-1 text-gray-600 hover:bg-hover focus-visible:ring-focus focus-visible:ring-primary focus-visible:outline-hidden focus-visible:ring-inset"
      aria-label="Show hidden breadcrumbs"
      onclick={() => toggleDropdown(overflowId)}
    >
      <span class="text-lg leading-none">…</span>
    </button>
    <DropdownPopover role="presentation" verticalAlign="bottom">
      <Menu aria-label="Hidden breadcrumb actions" class="gap-0">
        {#each plan.folded as c (c.id)}
          {#if c.isLoading || (c.current && !c.href)}
            <span
              class="tg-touch-row flex items-center gap-2 rounded-md px-3 py-1.5 {c.isLoading
                ? 'text-gray-500'
                : 'font-medium text-gray-1000'}"
              aria-current={c.current ? "page" : undefined}
            >
              {@render overflowContent(c)}
            </span>
          {:else}
            <a
              href={c.href ?? "#"}
              aria-current={c.current ? "page" : undefined}
              role="menuitem"
              tabindex="-1"
              class="tg-touch-row flex items-center gap-2 rounded-md px-3 py-1.5 text-gray-900 hover:bg-hover"
            >
              {@render overflowContent(c)}
            </a>
          {/if}
        {/each}
      </Menu>
    </DropdownPopover>
  </DropdownWrapper>
{/snippet}
