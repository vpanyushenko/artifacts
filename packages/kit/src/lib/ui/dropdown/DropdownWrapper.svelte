<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import type { Snippet } from "svelte";
  import { app } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { getContext, initContext } from "./context.svelte.js";

  type Props = {
    id?: string;
    isShowing?: boolean;
    openSource?: "pointer" | "keyboard" | "hover";
    children: Snippet;
    class?: string;
  };

  let {
    id,
    isShowing = $bindable(false),
    openSource = $bindable("keyboard"),
    children,
    class: classes = ""
  }: Props = $props();
  const generated_id = $props.id();
  let component_id = $derived(id ?? generated_id);

  initContext({ showing: isShowing, id: untrack(() => component_id), open_source: openSource });
  const context = getContext();

  $effect(() => {
    isShowing = context.showing;
    openSource = context.open_source;
  });

  $effect.pre(() => {
    if (context.id !== component_id) {
      if (app.dropdownId === context.id) app.dropdownId = component_id;

      context.id = component_id;
    }

    context.open_source = openSource;
  });

  onDestroy(() => {
    if (app.dropdownId === context.id || app.dropdownId === component_id) app.dropdownId = "";
  });
</script>

<div
  class:tg-dropdown-wrapper={true}
  class={merge("relative flex w-min flex-col", classes)}
  id={component_id}
>
  {@render children?.()}
</div>
