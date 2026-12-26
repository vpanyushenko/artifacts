<script lang="ts">
  import type { Snippet } from "svelte";
  import { app } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { getContext, resolvePanelOffsets } from "./context.svelte.js";

  type Props = { children?: Snippet; class?: string };

  let { children, class: classes = "" }: Props = $props();

  const context = getContext();

  // The lg:p*-[var(...)] classes below are static (one each), so the offset only applies at lg+,
  // matching the sidebars becoming overlays below lg.
  let offsets = $derived(resolvePanelOffsets(context, app));
</script>

<main
  id="js-tg-content-wrapper"
  style={`--tg-content-offset-l: ${offsets.left}; --tg-content-offset-r: ${offsets.right};`}
  class={merge(
    "pb-10 ease-[var(--motion-ease-out)] lg:pr-[var(--tg-content-offset-r)] lg:pl-[var(--tg-content-offset-l)]",
    context.just_mounted === true
      ? ""
      : "transition-all duration-[var(--motion-duration-gentle)] motion-reduce:transition-none"
  )}
  class:pt-16={context.has_nav_wrapper === true}
>
  <div
    class={merge(
      "xs:px-0 mx-auto max-w-[calc(80rem/var(--ui-scale-effective,1))] py-4 sm:p-4 lg:p-8",
      classes
    )}
    id="js-tg-layout-container"
  >
    {@render children?.()}
  </div>
</main>
