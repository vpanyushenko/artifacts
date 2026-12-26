<script lang="ts">
  import type { Snippet } from "svelte";
  import { merge } from "../../utils/css.js";
  import { initContext } from "./context.svelte.js";

  type Props = {
    id?: string;
    isOpen?: boolean;
    children?: Snippet;
    class?: string;
  };

  let { id, isOpen = $bindable(false), children, class: classes = "" }: Props = $props();
  const generated_id = $props.id();
  let component_id = $derived(id ?? generated_id);

  initContext({
    get: () => isOpen,
    set: (value) => (isOpen = value),
    getId: () => component_id
  });
</script>

<div class={merge("w-full", classes)} id={component_id}>
  {@render children?.()}
</div>
