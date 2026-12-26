<script lang="ts">
  import { createChartGroup, setChartGroup } from "#lib/ui/chart/group.svelte.js";
  import { untrack } from "svelte";
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { merge } from "../../utils/css.js";
  import { readPaddingSides } from "../../utils/padding.js";
  import { getCardContext, initCardContext } from "./context.svelte.js";

  // Other attributes, such as data-* and aria-*, land on the card's root so a caller can tag it.
  type Props = Omit<HTMLAttributes<HTMLDivElement>, "id" | "class" | "children"> & {
    id?: string;
    sticky?: boolean;
    top?: string;
    /** Cards that pass the same key share one chart cursor; each keeps its own readout and range. */
    chartSyncKey?: string;
    /** Exact time range for the card's charts, in place of the widest range among them. */
    chartRange?: [Date, Date];
    /**
     * How its parts pad their sides: `even`, their own; `tight`, 6px on both sides; `tight-left` or
     * `tight-right`, 6px on that side alone, the way a small action sits from the top and bottom.
     * Default is `"even"`
     */
    padding?: "even" | "tight" | "tight-left" | "tight-right";
    children?: Snippet;
    class?: string;
  };

  let {
    id,
    sticky = false,
    top = "6rem",
    chartSyncKey,
    chartRange,
    padding = "even",
    children = undefined,
    class: classes = "",
    ...props
  }: Props = $props();

  let padding_sides = $derived(readPaddingSides(padding));
  const generated_id = $props.id();
  const context_id = untrack(() => id ?? generated_id);

  const context = $state({
    has_body: false,
    has_footer: false,
    has_header: false,
    is_modal_card: false,
    is_drawer_card: false
  });

  initCardContext(context_id, context);
  setChartGroup(
    createChartGroup({ id: context_id, syncKey: () => chartSyncKey, range: () => chartRange })
  );
</script>

<div
  id={context_id}
  class:tg-js-container={true}
  style:top={sticky ? top : undefined}
  style:--tg-padding-left={padding_sides.left}
  style:--tg-padding-right={padding_sides.right}
  class={merge(
    `data-tg-card-wrapper ${sticky ? "sticky" : "relative"} flex w-full flex-col bg-transparent ring-1 ring-gray-200 sm:rounded-lg lg:col-span-2 lg:row-span-2 lg:row-end-2`,
    classes
  )}
  {...props}
>
  {@render children?.()}
</div>
