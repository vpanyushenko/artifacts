<script module lang="ts">
  const DROP_ZONE_KEY = Symbol("tglow-drop-zone");
  // How long a drag goes without a drag event before the next dragenter is a new drag.
  const NEW_DRAG_GAP_MS = 1000;
</script>

<script lang="ts">
  import { Paperclip } from "@lucide/svelte";
  import type { Snippet } from "svelte";
  import { getContext, setContext, untrack } from "svelte";
  import { motionFade } from "../../utils/motion.js";
  import { isFileDrag } from "../input/files.js";

  /**
   * An area files can be dropped on: while files are dragged over it an overlay covers it, and a drop
   * hands them to `onfiles`, never to whatever field sits under the pointer. Zones nest: the
   * innermost one under the pointer takes the drag and shows its own overlay while the one around it
   * steps back, so an app can take files anywhere while a question card takes its own.
   */
  type Props = {
    onfiles: (files: File[]) => void;
    /** What the overlay says. */
    label?: string;
    /**
     * Takes no files and shows no overlay, so a zone around it takes them; it still counts the
     * drag.
     */
    isDisabled?: boolean;
    /** The overlay's content in place of Kit's clip and label. */
    overlay?: Snippet;
    /** Classes on the zone, relative by default; "contents" leaves the layout to its children. */
    class?: string;
    children: Snippet;
  };

  let {
    onfiles,
    label = "Drop to attach",
    isDisabled = false,
    overlay = undefined,
    class: classes = "relative",
    children
  }: Props = $props();

  // Drags enter and leave every element inside the zone on the way, so every zone around the
  // pointer keeps the elements it is in, disabled or not: one enabled mid-drag shows its overlay at
  // once, and one disabled mid-drag still sees the drag leave. They are kept as a set, not counted:
  // an element redrawn mid-drag leaves from a node no longer in the zone, whose leave never reaches
  // it, so each event drops whatever is no longer inside. A zone steps back while one inside it
  // shows its own overlay.
  let zone: HTMLDivElement | undefined = $state();
  const entered_nodes = new Set<Node>();
  let is_dragged_over = $state(false);
  let active_inner_count = $state(0);
  let is_active = $derived(is_dragged_over && !isDisabled && active_inner_count === 0);

  function keepEnteredNodes() {
    for (const node of entered_nodes) {
      if (!zone?.contains(node)) entered_nodes.delete(node);
    }

    is_dragged_over = entered_nodes.size > 0;
  }

  function forgetEnteredNodes() {
    entered_nodes.clear();
    is_dragged_over = false;
  }

  const outer = getContext<{ report: (delta: number) => void } | undefined>(DROP_ZONE_KEY);

  setContext(DROP_ZONE_KEY, {
    report(delta: number) {
      active_inner_count += delta;
    }
  });

  // Reporting reads the outer zone's count, which this effect must not follow.
  $effect(() => {
    if (!is_active) return;

    untrack(() => outer?.report(1));

    return () => outer?.report(-1);
  });

  function isTaken(event: DragEvent) {
    return !isDisabled && isFileDrag(event);
  }

  function ondragenter(event: DragEvent) {
    if (!isFileDrag(event)) return;

    if (event.target instanceof Node) entered_nodes.add(event.target);

    keepEnteredNodes();

    if (!isDisabled) event.preventDefault();
  }

  // Taking the dragover also keeps the browser from drawing a drop caret in a field under the
  // pointer: the files go where the zone sends them, not there.
  function ondragover(event: DragEvent) {
    if (!isTaken(event)) return;

    event.preventDefault();
    event.stopPropagation();

    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
  }

  function ondragleave(event: DragEvent) {
    if (!isFileDrag(event)) return;

    if (event.target instanceof Node) entered_nodes.delete(event.target);

    keepEnteredNodes();
  }

  function ondrop(event: DragEvent) {
    const files = Array.from(event.dataTransfer?.files ?? []);

    if (isDisabled || files.length === 0) return;

    event.stopPropagation();
    forgetEnteredNodes();

    // A field inside that takes files itself, a rich textarea, already put them where its caret was.
    if (event.defaultPrevented) return;

    event.preventDefault();
    onfiles(files);
  }

  // A drag that ends anywhere (dropped elsewhere, cancelled with Escape) or leaves the window lets
  // the overlay go. Leaving the window is a dragleave to nothing at the window's edge. A drop is heard
  // on its way down, before any zone keeps it to itself: an inner zone's drop ends the drag for the
  // zone around it too, and one a switched-off zone lets fall through ends it for that zone.
  //
  // A drag can also end unheard (a leave the browser never sent). Over the page a drag fires
  // dragover at least every 350 ms (±200, as the HTML spec has it), so a dragenter after a quiet
  // second is a new drag, and what the last one left goes first.
  $effect(() => {
    const reset = () => forgetEnteredNodes();
    let last_drag_at = -Infinity;

    function resetOnWindowLeave(event: DragEvent) {
      const is_at_edge =
        event.clientX <= 0 ||
        event.clientY <= 0 ||
        event.clientX >= window.innerWidth ||
        event.clientY >= window.innerHeight;

      if (!event.relatedTarget && is_at_edge) reset();
    }

    function resetOnNewDrag(event: DragEvent) {
      if (event.type === "dragenter" && event.timeStamp - last_drag_at > NEW_DRAG_GAP_MS) reset();

      last_drag_at = event.timeStamp;
    }

    window.addEventListener("dragend", reset, { capture: true });
    window.addEventListener("drop", reset, { capture: true });
    window.addEventListener("dragleave", resetOnWindowLeave, { capture: true });
    window.addEventListener("dragenter", resetOnNewDrag, { capture: true });
    window.addEventListener("dragover", resetOnNewDrag, { capture: true });

    return () => {
      window.removeEventListener("dragend", reset, { capture: true });
      window.removeEventListener("drop", reset, { capture: true });
      window.removeEventListener("dragleave", resetOnWindowLeave, { capture: true });
      window.removeEventListener("dragenter", resetOnNewDrag, { capture: true });
      window.removeEventListener("dragover", resetOnNewDrag, { capture: true });
    };
  });
</script>

<div
  bind:this={zone}
  class={classes}
  data-drop-zone
  data-drop-zone-active={is_active ? "" : undefined}
  role="presentation"
  {ondragenter}
  {ondragover}
  {ondragleave}
  {ondrop}
>
  {@render children()}

  {#if is_active}
    <div
      class="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-[inherit] border-2 border-dashed border-primary bg-[color-mix(in_srgb,var(--background-100)_92%,transparent)]"
      data-drop-zone-overlay
      transition:motionFade={{ duration: "quick" }}
    >
      {#if overlay}
        {@render overlay()}
      {:else}
        <span class="flex items-center gap-2 text-sm font-medium text-gray-1000">
          <Paperclip class="h-4 w-4" />
          {label}
        </span>
      {/if}
    </div>
  {/if}
</div>
