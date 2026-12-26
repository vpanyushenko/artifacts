<script lang="ts">
  import { untrack } from "svelte";
  import { app } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { Button } from "../button/index.js";
  import { Marker } from "../marker/index.js";
  import { SkeletonSquare } from "../skeleton/index.js";
  import { resolveColumnNodes, resolveEdgePath, resolveEdgeSpread } from "./flow-geometry.js";
  import type { FlowColumn, FlowEdge, FlowNode, FlowStatus, FlowTone } from "./types.d.ts";

  /**
   * ALPHA. Columns of nodes joined by edges: records flow left to right in the wide layout and top to
   * bottom in the compact one. Nodes are HTML, so long names wrap instead of overflowing, and edges
   * are drawn from the nodes' measured positions.
   */
  type Props = {
    columns: FlowColumn[];
    edges: FlowEdge[];
    layout?: "auto" | "wide" | "compact";
    /** Container width below which the auto layout turns compact. */
    wideMinWidth?: number;
    onnodeclick?: (node: FlowNode) => void;
    class?: string;
  };

  let {
    columns,
    edges,
    layout = "auto",
    wideMinWidth = 760,
    onnodeclick = undefined,
    class: classes = ""
  }: Props = $props();

  // Work in progress is purple, as the App's backfills are: blue already means a spare server.
  const MARKER_COLORS: Record<FlowTone, "green" | "purple" | "amber" | "red" | "gray"> = {
    live: "green",
    working: "purple",
    attention: "amber",
    failed: "red",
    muted: "gray"
  };

  // The App dashboard's pipeline language: records moving are marching dashes, an idle connection
  // is a still, finer dash.
  const EDGE_CLASSES: Record<FlowTone, string> = {
    live: "flow-edge stroke-green-700",
    working: "flow-edge stroke-purple-600",
    attention: "idle-edge stroke-amber-600",
    failed: "idle-edge stroke-red-600",
    muted: "idle-edge stroke-gray-500"
  };

  function edgeClass(tone: FlowTone, is_pending: boolean) {
    if (!is_pending) return EDGE_CLASSES[tone];

    return tone === "attention" || tone === "failed" ? EDGE_CLASSES[tone] : EDGE_CLASSES.muted;
  }

  let container: HTMLDivElement | undefined = $state();
  let container_width = $state(0);

  let resolved_layout: "wide" | "compact" = $derived.by(() => {
    if (layout !== "auto") return layout;
    if (app.width === "sm") return "compact";

    return container_width >= wideMinWidth ? "wide" : "compact";
  });

  let visible_columns = $derived(
    columns
      .map((column) => ({ ...column, shown: resolveColumnNodes(column, resolved_layout) }))
      .filter((column) => column.shown.length > 0)
  );

  // Edges are drawn from measured boxes. A ResizeObserver on every node and on the container bumps
  // this counter, and the paths recompute from fresh measurements.
  const elements = new Map<string, HTMLElement>();
  let layout_version = $state(0);
  let observer: ResizeObserver | null = null;

  // Untracked: an attachment that calls this must not depend on the counter it bumps.
  function remeasure() {
    untrack(() => (layout_version += 1));
  }

  function track(id: string) {
    return (element: HTMLElement) => {
      elements.set(id, element);
      observer ??= new ResizeObserver(remeasure);
      observer.observe(element);
      remeasure();
      return () => {
        elements.delete(id);
        observer?.unobserve(element);
      };
    };
  }

  function trackContainer(element: HTMLDivElement) {
    observer ??= new ResizeObserver(remeasure);
    observer.observe(element);
    return () => observer?.unobserve(element);
  }

  // A node can move without resizing when a sibling column changes height; re-measure after every
  // change to what is drawn.
  $effect(() => {
    void visible_columns;
    void edges;

    const frame = requestAnimationFrame(remeasure);

    return () => cancelAnimationFrame(frame);
  });

  $effect(() => () => observer?.disconnect());

  let paths = $derived.by(() => {
    void layout_version;

    if (!container) return [];

    const origin = container.getBoundingClientRect();
    const boxes = new Map<string, { left: number; top: number; width: number; height: number }>();

    for (const [id, element] of elements) {
      const rect = element.getBoundingClientRect();

      boxes.set(id, {
        left: rect.left - origin.left,
        top: rect.top - origin.top,
        width: rect.width,
        height: rect.height
      });
    }

    const drawn = edges.filter((edge) => boxes.has(edge.from) && boxes.has(edge.to));
    const spread = resolveEdgeSpread(drawn, boxes);

    return drawn.map((edge) => {
      const key = `${edge.from}:${edge.to}`;
      const from = boxes.get(edge.from);
      const to = boxes.get(edge.to);

      return {
        key,
        tone: edge.tone,
        is_pending: edge.isPending ?? false,
        d: from && to ? resolveEdgePath(from, to, resolved_layout, spread.get(key) ?? 0) : ""
      };
    });
  });

  function nodeBackground(node: FlowNode) {
    if (node.variant === "step") return "bg-background-200";
    if (node.variant === "gap")
      return "bg-background-100 border border-dashed border-gray-500 ring-0";

    return "bg-background-100";
  }
</script>

{#snippet status(value: FlowStatus)}
  <span class="flex items-start gap-1.5 text-xs font-normal text-gray-900">
    <Marker
      color={MARKER_COLORS[value.tone]}
      size="xs"
      variant={value.tone === "muted" ? "ring" : "fill"}
      animation={value.tone === "working" ? "pulse" : undefined}
      class="mt-1"
    />
    <span class="break-words">{value.label}</span>
  </span>
  {#if value.progress}
    <span class="mt-0.5 block h-1 w-full overflow-hidden rounded-full bg-gray-alpha-200">
      <span
        class="block h-full rounded-full bg-purple-500"
        style:width="{Math.min(
          100,
          (value.progress.done / Math.max(1, value.progress.total)) * 100
        )}%"
      ></span>
    </span>
  {/if}
  {#if value.detail}
    <span class="text-xs font-normal text-gray-900">{value.detail}</span>
  {/if}
{/snippet}

{#snippet nodeBody(node: FlowNode)}
  <span class="flex w-full min-w-0 flex-col items-start gap-1 text-left">
    {#if node.eyebrow}<span class="text-xs font-normal text-gray-900">{node.eyebrow}</span>{/if}
    <span class={merge("text-sm font-semibold break-words", node.isTitleMono ? "font-mono" : "")}
      >{node.title}</span
    >
    {#each node.lines ?? [] as line, index (index)}
      {@const value = typeof line === "string" ? { text: line, isMono: false } : line}
      <span
        class={merge(
          "text-xs font-normal break-words text-gray-1000",
          value.isMono ? "font-mono break-all" : ""
        )}>{value.text}</span
      >
    {/each}
    {#if node.fields?.length}
      <span class="flex w-full flex-col gap-0.5 font-mono text-xs font-normal text-gray-900">
        {#each node.fields as field (field)}<span class="break-all">{field}</span>{/each}
      </span>
    {/if}
    {#each node.statuses ?? [] as value, index (index)}{@render status(value)}{/each}
    {#if node.footer}<span class="text-xs font-normal text-gray-900">{node.footer}</span>{/if}
  </span>
{/snippet}

{#snippet flowNode(node: FlowNode)}
  {#if node.variant === "loading"}
    <div {@attach track(node.id)}>
      <SkeletonSquare class="h-16 w-full rounded-lg" />
    </div>
  {:else if node.variant === "empty"}
    <div
      {@attach track(node.id)}
      class="rounded-lg border border-dashed border-gray-alpha-300 p-3 text-center text-xs text-gray-900"
    >
      {node.title}
    </div>
  {:else}
    <div class="relative h-full" {@attach track(node.id)}>
      {#if node.isStack}
        <div
          class="absolute -top-1 right-1 left-1 h-8 rounded-lg border border-gray-alpha-300 bg-background-100"
          aria-hidden="true"
        ></div>
      {/if}
      {#if node.href}
        <Button
          href={node.href}
          theme="outline"
          class={merge("relative h-full w-full items-start rounded-lg p-3", nodeBackground(node))}
        >
          {@render nodeBody(node)}
        </Button>
      {:else if onnodeclick}
        <Button
          theme="outline"
          class={merge("relative h-full w-full items-start rounded-lg p-3", nodeBackground(node))}
          onclick={() => onnodeclick?.(node)}
        >
          {@render nodeBody(node)}
        </Button>
      {:else}
        <div
          class={merge(
            "relative h-full w-full rounded-lg border border-gray-alpha-400 p-3",
            nodeBackground(node)
          )}
        >
          {@render nodeBody(node)}
        </div>
      {/if}
    </div>
  {/if}
{/snippet}

<div
  class={merge("relative w-full py-2", classes)}
  bind:this={container}
  bind:clientWidth={container_width}
  {@attach trackContainer}
>
  <svg
    class="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
    aria-hidden="true"
  >
    {#each paths as path (path.key)}
      <path d={path.d} fill="none" class={edgeClass(path.tone, path.is_pending)} />
    {/each}
  </svg>

  {#if resolved_layout === "wide"}
    <div
      class="relative grid items-center gap-x-12"
      style:grid-template-columns={visible_columns
        .map((column) => `minmax(0, ${column.width ?? 1}fr)`)
        .join(" ")}
    >
      {#each visible_columns as column (column.id)}
        <div class="flex flex-col gap-3">
          {#each column.shown as node (node.id)}{@render flowNode(node)}{/each}
        </div>
      {/each}
    </div>
  {:else}
    <div class="relative mx-auto flex w-full max-w-md flex-col gap-10">
      {#each visible_columns as column (column.id)}
        {#if column.shown.length === 1}
          <div class="mx-auto w-full max-w-[16rem]">{@render flowNode(column.shown[0])}</div>
        {:else}
          <div class="grid grid-cols-2 gap-4">
            {#each column.shown as node (node.id)}{@render flowNode(node)}{/each}
          </div>
        {/if}
      {/each}
    </div>
  {/if}
</div>

<style>
  path {
    stroke-width: 1.5;
  }

  .idle-edge {
    stroke-dasharray: 3 5;
  }

  .flow-edge {
    stroke-dasharray: 5 5;
    animation: flow-edge 0.8s linear infinite;
  }

  @keyframes flow-edge {
    to {
      stroke-dashoffset: -10;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .flow-edge {
      animation: none;
    }
  }
</style>
